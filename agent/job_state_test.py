"""Exercise scheduled job results across separate reporter polls, without systemd."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import skyserver_agent as agent


def completion(run, result):
    return json.dumps({
        "USER_INVOCATION_ID": str(run) * 32,
        "__MONOTONIC_TIMESTAMP": str(run * 200 + 10),
        "JOB_RESULT": result,
        "MESSAGE": "Finished fixture." if result == "done" else "Failed to start fixture.",
    })


class JobStateRestartTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "jobs.json"

    def poll(self, run, active, result="success", journal=None):
        # The reporter is a oneshot. Only the state file survives each poll.
        state = agent.load_job_state(self.path)
        # Run 1 starts at 100 and exits at 200, run 2 at 300/400, etc.
        started = run * 200 - 100
        completed = started - 100 if active == "activating" else started + 100
        output = (
            "Id=fixture.timer\nLoadState=loaded\nActiveState=active\n\n"
            f"Id=fixture.service\nLoadState=loaded\nActiveState={active}\nResult={result}\n"
            "Type=oneshot\nRemainAfterExit=no\n"
            f"InactiveEnterTimestampMonotonic={completed}\nInactiveExitTimestampMonotonic={started}\n"
            f"ExecMainExitTimestampMonotonic={0 if active == 'activating' else completed}\n"
            f"InvocationID={str(run) * 32}"
        )
        replies = [] if journal is None else [journal]
        with patch.object(agent, "USER_TIMERS", [("fixture", "Fixture", "fixture")]), \
             patch.object(subprocess, "run", side_effect=replies) as command:
            items = agent.extra_items("", "", output, state)
        if journal is not None:
            command.assert_called_once()
            self.assertEqual(command.call_args.args[0][0], "journalctl")
        agent.save_job_state(state, self.path)
        return next(item["up"] for item in items if item["id"] == "fixture")

    def test_unavailable_journal_keeps_failure_until_missed_success_is_confirmed(self):
        # A same-named system job must not supply or overwrite the user result.
        agent.save_job_state({"fixture": "success"}, self.path)
        self.assertFalse(self.poll(1, "failed", "exit-code"))
        # Run 2 succeeded between polls. Repeated polls see only run 3 in flight.
        for reply in (subprocess.TimeoutExpired("journalctl", 1, output=completion(2, "done")),
                      FileNotFoundError(), subprocess.CompletedProcess([], 0, stdout="")):
            with self.subTest(reply=type(reply).__name__):
                self.assertFalse(self.poll(3, "activating", journal=reply))
                self.assertEqual(agent.load_job_state(self.path),
                                 {"fixture": "success", "user:fixture": "exit-code"})

        success = subprocess.CompletedProcess([], 0, stdout=completion(2, "done"))
        self.assertTrue(self.poll(3, "activating", journal=success))
        self.assertEqual(agent.load_job_state(self.path).get("user:fixture"), "success")
        self.assertTrue(self.poll(3, "activating", journal=FileNotFoundError()))

    def test_missed_failure_without_usable_cache_then_observed_success(self):
        for initial in (None, "", "{"):
            with self.subTest(initial=initial):
                if initial is not None:
                    self.path.write_text(initial, encoding="utf-8")
                self.assertEqual(agent.load_job_state(self.path), {})
                failure = subprocess.CompletedProcess([], 0, stdout=completion(1, "failed"))
                self.assertFalse(self.poll(2, "activating", journal=failure))
                self.assertEqual(agent.load_job_state(self.path).get("user:fixture"), "failed")
                self.assertTrue(self.poll(2, "inactive"))
                self.assertEqual(agent.load_job_state(self.path).get("user:fixture"), "success")
