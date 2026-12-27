import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from http.client import HTTPMessage
from pathlib import Path
from unittest.mock import patch

from skyserver_agent import (
    CONTAINERS,
    TIMERS,
    chumei_pipeline_freshness,
    collect_items,
    container_status,
    extra_items,
    load_job_state,
    parse_docker_states,
    parse_systemctl_show,
    read_blog_edge_state,
    save_job_state,
    scheduled_job_status,
    timer_job_status,
)


def docker_line(name, **state):
    return f"/{name}\t{json.dumps(state)}"


def systemd_block(unit, **properties):
    return "\n".join([f"Id={unit}", *(f"{key}={value}" for key, value in properties.items())])


def units(service=None, timer=None):
    timer = {"LoadState": "loaded", "ActiveState": "active", **(timer or {})}
    service = {"LoadState": "loaded", "ActiveState": "inactive", "Result": "success",
               "ExecMainStatus": "0", "ExecMainExitTimestampMonotonic": "123", **(service or {})}
    return {"job.timer": timer, "job.service": service}


class ContainerStatusTest(unittest.TestCase):
    def test_running_without_healthcheck_is_up(self):
        states = parse_docker_states(docker_line("api", Status="running"))
        self.assertEqual(container_status("api", states), (True, "Running"))

    def test_healthcheck_must_be_healthy(self):
        for health, up in (("healthy", True), ("starting", False), ("unhealthy", False)):
            with self.subTest(health=health):
                states = parse_docker_states(docker_line("api", Status="running", Health={"Status": health}))
                self.assertEqual(container_status("api", states)[0], up)

    def test_stopped_or_missing_containers_are_down(self):
        states = parse_docker_states("\n".join([
            docker_line("exited", Status="exited", ExitCode=137),
            docker_line("restarting", Status="restarting"),
            "garbage line",
            "/bad\t{",
        ]))
        self.assertEqual(container_status("exited", states), (False, "Container exited 137"))
        self.assertEqual(container_status("restarting", states), (False, "Container restarting"))
        self.assertEqual(container_status("bad", states), (False, "Container not found"))
        self.assertEqual(container_status("missing", states), (False, "Container not found"))


class TimerJobStatusTest(unittest.TestCase):
    def test_parses_systemctl_show_blocks(self):
        output = "\n\n".join([
            systemd_block("job.timer", LoadState="loaded", ActiveState="active"),
            systemd_block("job.service", LoadState="loaded", ActiveState="inactive", Result="success"),
        ]) + "\n"
        parsed = parse_systemctl_show(output)
        self.assertEqual(parsed["job.timer"]["ActiveState"], "active")
        self.assertEqual(parsed["job.service"]["Result"], "success")

    def test_last_successful_run_is_up(self):
        self.assertEqual(timer_job_status("job", units()), (True, "Scheduled · last run ok"))

    def test_never_run_job_is_up_until_its_first_trigger(self):
        self.assertEqual(timer_job_status("job", units({"ExecMainExitTimestampMonotonic": "0"})),
                         (True, "Scheduled · not run yet"))

    def test_failed_run_is_down(self):
        up, detail = timer_job_status("job", units({"ActiveState": "failed", "Result": "exit-code",
                                                    "ExecMainStatus": "1"}))
        self.assertFalse(up)
        self.assertIn("exit-code, exit 1", detail)

    def test_missing_or_stopped_timer_is_down(self):
        self.assertEqual(timer_job_status("job", {}), (False, "Timer not installed"))
        self.assertEqual(timer_job_status("job", units(timer={"LoadState": "not-found"})),
                         (False, "Timer not installed"))
        self.assertEqual(timer_job_status("job", units(timer={"ActiveState": "inactive"})),
                         (False, "Timer inactive"))

    def test_failed_job_stays_down_while_retry_runs(self):
        running = units({"ActiveState": "activating", "Result": "success"})
        self.assertEqual(timer_job_status("job", running), (True, "Running"))
        up, detail = timer_job_status("job", running, previous_result="exit-code")
        self.assertFalse(up)
        self.assertIn("previous result exit-code", detail)


class ChumeiPipelineFreshnessTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "pipeline.json"
        self.now = datetime(2026, 10, 18, 0, 0, tzinfo=timezone.utc)

    def write(self, age_minutes=10, results=None, completed=None):
        self.path.write_text(json.dumps({
            "last_run": completed or (self.now - timedelta(minutes=age_minutes)).isoformat(),
            "last_results": results if results is not None else {"extract": True, "build": True},
        }), encoding="utf-8")

    def check(self):
        return chumei_pipeline_freshness(self.path, now=self.now)

    def test_successful_publish_is_fresh_until_deadline(self):
        self.write(age_minutes=240)
        self.assertTrue(self.check()[0])

    def test_stale_success_is_down_even_when_file_was_just_written(self):
        self.write(age_minutes=241)
        up, detail = self.check()
        self.assertFalse(up)
        self.assertIn("Pipeline stale", detail)

    def test_failed_publish_is_not_a_success_heartbeat(self):
        for results in ({"build": False}, {"build": True, "telegram": False}, {}):
            with self.subTest(results=results):
                self.write(results=results)
                self.assertFalse(self.check()[0])

    def test_optional_fetch_failure_does_not_override_producer_success(self):
        self.write(results={"facebook": False, "extract": True, "build": True})
        self.assertTrue(self.check()[0])

    def test_missing_or_malformed_evidence_is_not_healthy(self):
        self.assertFalse(self.check()[0])
        for content in ("{", "null", "[]", '{"last_results": true}',
                        '{"last_results": {"build": true}, "last_run": 42}'):
            with self.subTest(content=content):
                self.path.write_text(content, encoding="utf-8")
                self.assertFalse(self.check()[0])

    def test_timezone_required_and_future_timestamp_rejected(self):
        self.write(completed="2026-10-18T00:00:00")
        self.assertFalse(self.check()[0])
        self.write(age_minutes=-5)
        self.assertFalse(self.check()[0])

    def test_utc_z_and_small_clock_skew_are_supported(self):
        self.write(completed="2026-10-18T00:00:30Z")
        self.assertTrue(self.check()[0])


class ScheduledJobStatusTest(unittest.TestCase):
    def test_idle_success_requires_fresh_chumei_publish(self):
        with patch("skyserver_agent.chumei_pipeline_freshness", return_value=(False, "Pipeline stale")):
            up, detail = scheduled_job_status("chumei-pipeline", "job", units())
        self.assertFalse(up)
        self.assertIn("Pipeline stale", detail)

    def test_running_job_does_not_hide_stale_publish(self):
        with patch("skyserver_agent.chumei_pipeline_freshness", return_value=(False, "Pipeline stale")):
            self.assertFalse(scheduled_job_status("chumei-pipeline", "job", units({"ActiveState": "activating"}))[0])

    def test_fresh_artifact_cannot_hide_systemd_failure(self):
        with patch("skyserver_agent.chumei_pipeline_freshness") as freshness:
            self.assertFalse(scheduled_job_status("chumei-pipeline", "job", units({"Result": "exit-code"}))[0])
            freshness.assert_not_called()

    def test_other_jobs_use_systemd_status_only(self):
        with patch("skyserver_agent.chumei_pipeline_freshness") as freshness:
            self.assertEqual(scheduled_job_status("harmonica-social-fast", "job", units()),
                             (True, "Scheduled · last run ok"))
            freshness.assert_not_called()


class CollectItemsTest(unittest.TestCase):
    def test_reports_every_monitor_with_wire_shape_and_records_results(self):
        docker = "\n".join(docker_line(container, Status="running") for _, _, container in CONTAINERS)
        blocks = []
        for _, _, unit in TIMERS:
            blocks.append(systemd_block(f"{unit}.timer", LoadState="loaded", ActiveState="active"))
            blocks.append(systemd_block(f"{unit}.service", LoadState="loaded", ActiveState="inactive",
                                        Result="success", ExecMainExitTimestampMonotonic="5"))
        job_state = {}
        with patch("skyserver_agent.chumei_pipeline_freshness", return_value=(True, "Fresh")):
            items = collect_items(docker, "\n\n".join(blocks), job_state)
        self.assertEqual([item["id"] for item in items],
                         [identifier for identifier, _, _ in CONTAINERS + TIMERS])
        self.assertNotIn("chumei-promo-files", [item["id"] for item in items])
        for item in items:
            self.assertEqual(set(item), {"id", "name", "kind", "up", "detail"})
            self.assertTrue(item["up"], item)
        self.assertEqual(set(job_state.values()), {"success"})

    def test_youtube_matcher_failing_after_a_web_release_is_down(self):
        # 2026-12-03: the new web image moved the code, so every 5-minute run exited 1.
        blocks = [
            systemd_block("youtube-board-ts-recent.timer", LoadState="loaded", ActiveState="active"),
            systemd_block("youtube-board-ts-recent.service", LoadState="loaded", ActiveState="failed",
                          Result="exit-code", ExecMainStatus="1", ExecMainExitTimestampMonotonic="5"),
        ]
        job_state = {}
        items = {item["id"]: item for item in collect_items("", "\n\n".join(blocks), job_state)}
        matcher = items["youtube-ts-recent"]
        self.assertFalse(matcher["up"])
        self.assertEqual(matcher["detail"], "Last run failed · exit-code, exit 1")
        self.assertEqual(job_state["youtube-board-ts-recent"], "exit-code")

    def test_job_state_round_trips_and_ignores_invalid_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "jobs.json"
            save_job_state({"job": "exit-code"}, path)
            self.assertEqual(load_job_state(path), {"job": "exit-code"})
            path.write_text('{"job": 1, "other": "success"}', encoding="utf-8")
            self.assertEqual(load_job_state(path), {"other": "success"})
            path.write_text("[]", encoding="utf-8")
            self.assertEqual(load_job_state(path), {})


class MissedJobCompletionTest(unittest.TestCase):
    def sample(self, state, journal="", *, user=True, **properties):
        unit = "myzilla-health-monitor" if user else "harmonica-social-fast"
        output = "\n\n".join([
            systemd_block(f"{unit}.timer", LoadState="loaded", ActiveState="active"),
            systemd_block(f"{unit}.service", LoadState="loaded", ActiveState="activating",
                          **({"Result": "success", "Type": "oneshot", "RemainAfterExit": "no",
                              "ExecMainExitTimestampMonotonic": "0", "ExecMainStatus": "0",
                              "InactiveEnterTimestampMonotonic": "200",
                              "InactiveExitTimestampMonotonic": "300",
                              "InvocationID": "2" * 32} | properties)),
        ])
        with patch("skyserver_agent.command_output", return_value=journal) as command:
            items = extra_items("", "", output, state) if user else collect_items("", output, state)
        return next(item for item in items if item["id"] == unit), command

    def record(self, *, user=True, result="done", stamp="210", invocation="1" * 32,
               message="Finished MyZilla health monitor."):
        invocation_field = "USER_INVOCATION_ID" if user else "INVOCATION_ID"
        return json.dumps({
            invocation_field: invocation, "JOB_RESULT": result, "__MONOTONIC_TIMESTAMP": stamp,
            "MESSAGE": message,
        })

    def test_active_samples_recover_after_missed_success(self):
        for user, key in ((True, "user:myzilla-health-monitor"), (False, "harmonica-social-fast")):
            with self.subTest(user=user):
                state = {key: "exit-code"}
                item, command = self.sample(state, self.record(user=user), user=user)
                self.assertEqual((item["up"], item["detail"]), (True, "Running"))
                self.assertEqual(state[key], "success")
                args = command.call_args.args[0]
                self.assertIn("--boot", args)
                self.assertIn("MESSAGE_ID=39f53479d3a045ac8e11786248231fbf", args)
                self.assertIn("MESSAGE_ID=be02cf6855d2428ba40df7e9d022f03d", args)
                self.assertIn(f"{'USER_UNIT' if user else 'UNIT'}={key.removeprefix('user:')}.service", args)

    def test_failed_retry_survives_reset_result_and_stale_or_unrelated_success(self):
        key = "user:myzilla-health-monitor"
        for journal in ("", "{", self.record(stamp="199"), self.record(stamp="300"),
                        self.record(invocation="2" * 32), self.record(invocation="z" * 32),
                        self.record(message="Condition check resulted in the unit being skipped.")):
            with self.subTest(journal=journal):
                state = {key: "exit-code"}
                item, _ = self.sample(state, journal, ExecMainExitTimestampMonotonic="350")
                self.assertFalse(item["up"])
                self.assertIn("previous result exit-code", item["detail"])
                self.assertEqual(state[key], "exit-code")

    def test_failure_missed_while_idle_is_reported_during_retry(self):
        state = {"user:myzilla-health-monitor": "success"}
        item, _ = self.sample(state, self.record(result="failed"))
        self.assertFalse(item["up"])
        self.assertIn("previous result failed", item["detail"])

    def test_retry_finishing_after_poll_does_not_hide_previous_failure(self):
        state = {"user:myzilla-health-monitor": "success"}
        journal = self.record(result="failed") + "\n" + self.record(stamp="350", invocation="2" * 32)
        item, command = self.sample(state, journal)
        self.assertFalse(item["up"])
        self.assertIn("--lines=2", command.call_args.args[0])

    def test_first_run_has_no_prior_completion_to_reconcile(self):
        state = {}
        item, command = self.sample(state, InactiveEnterTimestampMonotonic="0")
        self.assertEqual((item["up"], item["detail"]), (True, "Running"))
        command.assert_not_called()
        self.assertEqual(state, {})

    def test_one_shot_with_exec_condition_is_not_inferred_successful(self):
        state = {"user:myzilla-health-monitor": "exit-code"}
        item, _ = self.sample(state, self.record(), ExecCondition="{ path=/usr/bin/false }")
        self.assertFalse(item["up"])
        item, _ = self.sample({}, self.record(result="failed"), ExecCondition="{ path=/usr/bin/false }")
        self.assertFalse(item["up"])


class MigrationCoverageTest(unittest.TestCase):
    def test_missing_targets_fail_closed(self):
        items = extra_items('', '', '', {})
        self.assertTrue(items)
        self.assertTrue(all(not item['up'] for item in items))
        self.assertEqual(len(items), len({item['id'] for item in items}))

    def test_generated_names_and_unhealthy_members(self):
        docker = docker_line('dokploy.1.new-task', Status='running', Health={'Status': 'healthy'})
        items = {item['id']: item for item in extra_items(docker, '', '', {})}
        self.assertTrue(items['dokploy']['up'])
        docker += '\n' + docker_line('dokploy.1.failed-task', Status='exited', ExitCode=1)
        items = {item['id']: item for item in extra_items(docker, '', '', {})}
        self.assertTrue(items['dokploy']['up'])
        self.assertIn('historical stopped task', items['dokploy']['detail'])

    def test_only_stopped_matches_remain_down(self):
        docker = docker_line('dokploy.1.failed-task', Status='exited', ExitCode=1)
        items = {item['id']: item for item in extra_items(docker, '', '', {})}
        self.assertFalse(items['dokploy']['up'])
        self.assertIn('Container exited 1', items['dokploy']['detail'])

    def test_system_and_user_units_do_not_mix(self):
        block = 'Id=host-observer.service\nLoadState=loaded\nActiveState=active'
        wrong = {item['id']: item for item in extra_items('', block, '', {})}
        right = {item['id']: item for item in extra_items('', '', block, {})}
        self.assertFalse(wrong['host-observer.service']['up'])
        self.assertTrue(right['host-observer.service']['up'])

    def test_http_503_remains_down_and_expected_redirect_is_up(self):
        import skyserver_agent as agent
        from unittest.mock import MagicMock, patch
        opener = MagicMock()
        response = MagicMock()
        response.__enter__.return_value.status = 308
        with patch.object(agent, 'HTTP_CHECKS', [('traffic', 'http://127.0.0.1/', 'traffic.observe.tw', (308,))]), patch.object(agent.urllib.request, 'build_opener', return_value=opener):
            opener.open.return_value = response
            self.assertTrue(agent.http_items()[0]['up'])
        with patch.object(agent, 'HTTP_CHECKS', [('observer', 'http://127.0.0.1/health', None, (200,))]), patch.object(agent.urllib.request, 'build_opener', return_value=opener):
            opener.open.side_effect = agent.urllib.error.HTTPError('http://127.0.0.1/health', 503, 'Unavailable', {}, None)
            self.assertFalse(agent.http_items()[0]['up'])


class ApplicationReadinessTest(unittest.TestCase):
    @patch("skyserver_agent.urllib.request.build_opener")
    def test_reader_stream_and_local_health(self, build):
        import skyserver_agent as agent
        from unittest.mock import MagicMock

        def probe(mime, frame, status=200):
            stream, health = MagicMock(), MagicMock()
            stream.status = 200
            stream.headers = {"Content-Type": mime}
            stream.readline.side_effect = frame
            health.status = status
            build.return_value.open.side_effect = lambda req, timeout: (
                stream if req.full_url.endswith("/api/readers") else health)
            stream.__enter__.return_value = stream
            health.__enter__.return_value = health
            checks = [item for item in agent.HTTP_CHECKS if item[0] in ("lean-readers-http", "pocketlog-http")]
            with patch.object(agent, "HTTP_CHECKS", checks):
                result = {item["id"]: item for item in agent.http_items()}
            self.assertEqual(len(result), 2)
            stream.__exit__.assert_called_once()
            stream.read.assert_not_called()
            health.read.assert_not_called()
            self.assertNotIn("fixture", json.dumps(result))
            return result["lean-readers-http"]["up"], result["pocketlog-http"]["up"]

        mime = "text/event-stream"
        self.assertEqual(probe(mime, [b'data: [{"id":"fixture"}]\n', b'\n']), (True, True))
        self.assertEqual(probe(mime, [b'data: []\n', b'\n'], 503), (True, False))
        for lines in ([b''], [b'data: [\n'], [b'data: {}\n'], [b'data: []\n', b''], [TimeoutError()]):
            self.assertEqual(probe(mime, lines), (False, True))
        self.assertEqual(probe("text/html", []), (False, True))


class BlogEdgeMonitoringTest(unittest.TestCase):
    state = {"active": "green", "generation": 7, "commit": "a" * 40}

    def services(self, active, selected_state="active", edge_state="active", standby="inactive"):
        selected_color = active["active"] if active else "green"
        blocks = [systemd_block("blog-observe-edge.service", LoadState="loaded", ActiveState=edge_state)]
        for role in ("web", "gateway"):
            for color in ("blue", "green"):
                blocks.append(systemd_block(f"blog-observe-{role}@{color}.service",
                                            LoadState="loaded",
                                            ActiveState=selected_state if color == selected_color else standby))
        return {item["id"]: item for item in extra_items("", "", "\n\n".join(blocks), {}, active)}

    def test_only_selected_slot_must_run_for_either_color(self):
        for color, standby in (("green", "blue"), ("blue", "green")):
            with self.subTest(color=color):
                items = self.services(self.state | {"active": color})
                for role in ("web", "gateway"):
                    self.assertTrue(items[f"blog-observe-{role}@{color}.service"]["up"])
                    item = items[f"blog-observe-{role}@{standby}.service"]
                    self.assertTrue(item["up"])
                    self.assertEqual(item["detail"], "Standby · inactive")

    def test_selected_unit_edge_and_missing_selection_fail_closed(self):
        items = self.services(self.state, selected_state="failed", edge_state="failed")
        for unit in ("blog-observe-web@green.service", "blog-observe-gateway@green.service",
                     "blog-observe-edge.service"):
            self.assertFalse(items[unit]["up"])
        self.assertFalse(self.services(self.state, standby="failed")["blog-observe-web@blue.service"]["up"])
        self.assertFalse(next(item for item in extra_items("", "", "", {}, self.state)
                              if item["id"] == "blog-observe-web@blue.service")["up"])
        items = self.services(None)
        self.assertFalse(items["blog-observe-web@green.service"]["up"])
        self.assertFalse(items["blog-observe-gateway@blue.service"]["up"])

    def test_state_is_strict_and_missing_file_is_unavailable(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "active.json"
            self.assertIsNone(read_blog_edge_state(path))
            for value in ("{", "[]", json.dumps(self.state | {"active": "yellow"}),
                          '{"active":"blue",' + json.dumps(self.state)[1:],
                          '{"generation":6,' + json.dumps(self.state)[1:],
                          json.dumps(self.state | {"generation": True}),
                          json.dumps(self.state | {"generation": 2**53}),
                          json.dumps(self.state | {"commit": "short"}),
                          json.dumps(self.state | {"url": "http://example.invalid"})):
                with self.subTest(value=value):
                    path.write_text(value)
                    self.assertIsNone(read_blog_edge_state(path))
            path.write_text(json.dumps(self.state))
            self.assertEqual(read_blog_edge_state(path), self.state)

    @patch("skyserver_agent.urllib.request.build_opener")
    def test_http_uses_serving_edge_and_checks_response_identity(self, build_opener):
        response = build_opener.return_value.open.return_value.__enter__.return_value
        response.status = 200
        for color, port in (("green", 18175), ("blue", 18174)):
            with self.subTest(color=color):
                state = self.state | {"active": color}
                response.headers = {"X-Blog-Release": state["commit"], "X-Blog-Edge-Generation": "7"}
                # blog-observe-tw#17 uses the public slot name. Rollback builds
                # identify the same gateway by port instead.
                for identity in ({"slot": color}, {"port": port}):
                    response.read.return_value = json.dumps({"ok": True, "service": "weblog.tw", **identity}).encode()
                    self.assertTrue(self.blog_probe(state)["up"])
                request = next(call.args[0] for call in build_opener.return_value.open.call_args_list
                               if call.args[0].full_url.endswith("/healthz")
                               and call.args[0].get_header("Host") == "weblog.tw")
                self.assertEqual(request.full_url, "http://127.0.0.1:18160/healthz")

        self.assertFalse(self.blog_probe(None)["up"])
        self.assertFalse(self.blog_probe(self.state)["up"])  # wrong gateway port
        response.read.return_value = b'{"ok":true,"service":"weblog.tw","slot":"green"}'
        for headers in ({}, response.headers | {"X-Blog-Edge-Generation": "6"},
                        response.headers | {"X-Blog-Release": "b" * 40}):
            response.headers = headers
            self.assertFalse(self.blog_probe(self.state)["up"])
        response.headers = {"X-Blog-Release": self.state["commit"], "X-Blog-Edge-Generation": "7"}
        for body in (b"{", b'{"ok":false,"service":"weblog.tw","slot":"green"}'):
            response.read.return_value = body
            self.assertFalse(self.blog_probe(self.state)["up"])
        response.read.return_value = b'{"ok":true,"service":"weblog.tw","slot":"green"}'
        for status in (308, 503):
            response.status = status
            self.assertFalse(self.blog_probe(self.state)["up"])
        build_opener.return_value.open.side_effect = OSError("edge unreachable")
        self.assertFalse(self.blog_probe(self.state)["up"])

    @patch("skyserver_agent.urllib.request.build_opener")
    def test_blog_probe_requires_one_release_and_generation_header(self, build_opener):
        response = build_opener.return_value.open.return_value.__enter__.return_value
        response.status = 200
        response.read.return_value = b'{"ok":true,"service":"weblog.tw","slot":"green"}'
        for name, other in (("x-blog-release", "b" * 40), ("x-blog-edge-generation", "6")):
            with self.subTest(name=name):
                response.headers = HTTPMessage()
                response.headers["X-Blog-Release"] = self.state["commit"]
                response.headers["X-Blog-Edge-Generation"] = "7"
                self.assertTrue(self.blog_probe(self.state)["up"])
                response.headers[name] = other
                self.assertFalse(self.blog_probe(self.state)["up"])

    def test_blog_health_rejects_ambiguous_or_unattributed_identity(self):
        from skyserver_agent import BLOG_GATEWAY_PORTS, blog_edge_health_matches

        headers = {"X-Blog-Release": self.state["commit"], "X-Blog-Edge-Generation": "7"}
        base = {"ok": True, "service": "weblog.tw"}
        port = BLOG_GATEWAY_PORTS["green"]
        for fields in ('"slot":"blue","slot":"green"', f'"port":0,"port":{port}',
                       '"service":"other","slot":"green"', '"ok":false,"slot":"green"'):
            raw = '{' + fields + ',"ok":true,"service":"weblog.tw"}'
            self.assertFalse(blog_edge_health_matches(self.state, headers, raw))
        for identity in ({}, {"slot": "blue"}, {"port": BLOG_GATEWAY_PORTS["blue"]},
                         {"slot": "blue", "port": port}, {"slot": "green", "port": port},
                         {"slot": "green", "port": BLOG_GATEWAY_PORTS["blue"]},
                         {"slot": None, "port": port}, {"port": str(port)}):
            self.assertFalse(blog_edge_health_matches(self.state, headers, json.dumps(base | identity)))
        for identity in ({"slot": "green"}, {"port": port}):
            for missing in ({"ok": True}, {"service": "weblog.tw"}, {"ok": True, "service": "other"},
                            {"ok": 1, "service": "weblog.tw"}):
                self.assertFalse(blog_edge_health_matches(self.state, headers, json.dumps(missing | identity)))

    def blog_probe(self, state):
        from skyserver_agent import http_items

        return next(item for item in http_items(state) if item["id"] == "blog-http")


if __name__ == "__main__":
    unittest.main()
