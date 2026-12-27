import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// One writer per file in the dashboard. Read the live state only when the
// previous rename has finished, so bursts don't queue copies of 24h history.
export function createSnapshotWriter(file) {
  let pending = Promise.resolve();
  return (state) => {
    const saved = pending.then(async () => {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, JSON.stringify(state), 'utf8');
      await rename(`${file}.tmp`, file);
    });
    // Report this failure to its caller without blocking the next report.
    pending = saved.catch(() => {});
    return saved;
  };
}
