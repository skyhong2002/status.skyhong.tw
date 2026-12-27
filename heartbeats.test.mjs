import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHeartbeats, heartbeatStatus } from './heartbeats.mjs';

function temporaryDataDir() {
  return mkdtempSync(join(tmpdir(), 'status-heartbeats-'));
}

const entry = { id: 'job', name: 'Job', periodSeconds: 60, graceSeconds: 30 };

test('reports heartbeat status across its deadline', () => {
  const now = 1_000_000;
  assert.deepEqual(heartbeatStatus(entry, null, now), { up: false, detail: 'No ping received yet' });
  assert.equal(heartbeatStatus(entry, now - 90_000, now).up, true);
  const late = heartbeatStatus(entry, now - 90_001, now);
  assert.equal(late.up, false);
  assert.match(late.detail, /Late/);
});

test('records configured heartbeats and persists their last ping', async () => {
  const dataDir = temporaryDataDir();
  const heartbeats = await createHeartbeats({ dataDir, config: [entry] });

  assert.equal(heartbeats.has('job'), true);
  assert.equal(heartbeats.has('nope'), false);
  assert.equal(await heartbeats.record('nope'), false);
  assert.equal(await heartbeats.record('job'), true);
  assert.equal(heartbeats.items()[0].up, true);

  const restarted = await createHeartbeats({ dataDir, config: [entry] });
  assert.equal(restarted.items()[0].up, true);
});

test('simultaneous heartbeats all succeed and survive a restart', async (t) => {
  const dataDir = temporaryDataDir();
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const config = Array.from({ length: 12 }, (_, i) => ({ ...entry, id: 'job-' + i }));
  const heartbeats = await createHeartbeats({ dataDir, config });
  const results = await Promise.allSettled(config.map(({ id }) => heartbeats.record(id)));
  for (const result of results) assert.deepEqual(result, { status: 'fulfilled', value: true });
  const restarted = await createHeartbeats({ dataDir, config });
  assert.deepEqual(restarted.items().filter((item) => !item.up), []);
});
