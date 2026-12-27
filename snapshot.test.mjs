import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSnapshotWriter } from './snapshot.mjs';

test('a failed snapshot rejects its caller and later reports publish in order', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'status-snapshots-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const data = join(dir, 'data');
  const file = join(data, 'agents.json');
  const save = createSnapshotWriter(file);
  await writeFile(data, 'not a directory');
  await assert.rejects(save({ version: 1 }), { code: 'EEXIST' });
  await rm(data);
  await Promise.all([save({ version: 2 }), save({ version: 3 })]);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { version: 3 });
});
