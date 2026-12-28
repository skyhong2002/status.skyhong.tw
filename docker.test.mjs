import assert from 'node:assert/strict';
import test from 'node:test';
import { containerStatus, runningProjects } from './docker.mjs';

const container = (name, state, project, status = state === 'running' ? 'Up 2 hours' : 'Exited (0) 6 days ago') => ({
  Id: `${name}-id`, Names: [`/${name}`], State: state, Status: status,
  Labels: project ? { 'com.docker.compose.project': project } : {},
});
const inspect = (exitCode, policy, extra = {}) => ({ RestartCount: 0, State: { ExitCode: exitCode, OOMKilled: false, Restarting: false, ...extra }, HostConfig: { RestartPolicy: { Name: policy } } });

test('a clean exit without a restart policy is a deliberate stop', () => {
  const item = containerStatus(container('test-db', 'exited', 'rewrite'), inspect(0, 'no'), new Set());
  assert.equal(item.up, true);
  assert.equal(item.stopped, true);
  assert.equal(item.detail, 'Stopped · Exited (0) 6 days ago');
});

test('a clean exit in a fully stopped Compose project is a deliberate stop', () => {
  const containers = [container('old-web', 'exited', 'old'), container('old-db', 'exited', 'old')];
  const item = containerStatus(containers[0], inspect(0, 'unless-stopped'), runningProjects(containers));
  assert.equal(item.stopped, true);
});

test('a clean exit while the rest of its project still runs is down', () => {
  const web = container('app-web', 'exited', 'app');
  for (const state of ['running', 'paused', 'restarting']) {
    const projects = runningProjects([web, container('app-db', state, 'app')]);
    for (const policy of ['no', 'unless-stopped']) {
      const item = containerStatus(web, inspect(0, policy), projects);
      assert.equal(item.up, false);
      assert.equal(item.stopped, undefined);
    }
  }
});

test('a successful Compose one-off stays visible without masking a stopped service', () => {
  const task = container('migrate', 'exited', 'app');
  const projects = runningProjects([task, container('web', 'running', 'app')]);
  const check = (exit = 0, policy = 'no', state = {}) =>
    containerStatus(task, inspect(exit, policy, state), projects);
  task.Labels['com.docker.compose.service'] = 'migrate';
  for (const flag of [undefined, 'False', 'yes']) {
    task.Labels['com.docker.compose.oneoff'] = flag;
    assert.equal(check().up, false);
  }
  for (const flag of ['True', 'true']) {
    task.Labels['com.docker.compose.oneoff'] = flag;
    assert.equal(check().stopped, true);
    assert.equal(check().up, true);
    assert.equal(check(1).up, false);
    assert.equal(check(0, 'unless-stopped').up, false);
    assert.equal(check(0, 'no', { OOMKilled: true }).up, false);
  }
});

test('a clean exit alone cannot excuse an unowned container with unknown or persistent restart policy', () => {
  const old = container('old', 'exited', null);
  assert.equal(containerStatus(old, inspect(0, 'no'), new Set()).stopped, true);
  for (const policy of [undefined, 'unless-stopped']) {
    assert.equal(containerStatus(old, inspect(0, policy), new Set()).up, false);
  }
});

test('crashes, OOM kills and unknown exit codes stay down', () => {
  assert.equal(containerStatus(container('crash', 'exited', null, 'Exited (1) 1 minute ago'), inspect(1, 'no'), new Set()).up, false);
  for (const state of [{ OOMKilled: true }, { Restarting: true }, { Error: 'failed' }, { Health: { Status: 'unhealthy' } }]) {
    assert.equal(containerStatus(container('db', 'exited', 'app'), inspect(0, 'no', state), new Set()).up, false);
  }
  assert.equal(containerStatus(container('lost', 'exited', null), null, new Set()).up, false);
});

test('running containers keep their health and restart details', () => {
  assert.equal(containerStatus(container('web', 'running', 'app'), inspect(0, 'always'), new Set(['app'])).up, true);
  for (const state of [{ Error: 'failed' }, { Health: { Status: 'unhealthy' } }]) {
    assert.equal(containerStatus(container('web', 'running', 'app'), inspect(0, 'always', state), new Set(['app'])).up, false);
  }
  const sick = containerStatus(container('web', 'running', 'app', 'Up 1 hour (unhealthy)'), { ...inspect(0, 'always'), RestartCount: 3 }, new Set(['app']));
  assert.equal(sick.up, false);
  assert.equal(sick.detail, 'Up 1 hour (unhealthy) · 3 restarts');
});

test('a reviewed disposable dependency can stop cleanly alongside live services', () => {
  const db = container('fixture-db', 'exited', 'sandbox');
  db.Labels['com.docker.compose.service'] = 'db';
  const live = runningProjects([db, container('web', 'running', 'sandbox')]);
  const approved = [{ project: 'sandbox', service: 'db' }];
  const check = (rules, state = {}, policy = 'no') => containerStatus(db,
    inspect(0, policy, { Status: 'exited', Running: false, Paused: false, Dead: false, Error: '', ...state }), live, rules);

  assert.equal(check(approved).up, true);
  assert.equal(check(approved).stopped, true);
  assert.equal(check(approved).name, 'fixture-db');
  for (const rules of [undefined, null, {}, [], ['sandbox/db'], [null], [{ project: 'sandbox' }],
    [{ ...approved[0], replica: 1 }],
    [{ project: 'production', service: 'db' }], [{ project: 'sandbox', service: '*' }]]) {
    assert.equal(check(rules).up, false);
  }
  for (const state of [{ ExitCode: 1 }, { OOMKilled: true }, { Restarting: true }, { Error: 'failed' },
    { Running: true }, { Paused: true }, { Dead: true },
    { Health: { Status: 'unhealthy' } }, { Status: 'running' }, { OOMKilled: undefined }]) {
    assert.equal(check(approved, state).up, false);
  }
  assert.equal(check(approved, {}, 'unless-stopped').up, false);
  delete db.Labels['com.docker.compose.service'];
  assert.equal(check(approved).up, false);
});
