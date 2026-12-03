import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { skyServerBackupHeartbeat } from './backup-policy.mjs';
import { createHeartbeats } from './heartbeats.mjs';

const app = await readFile(new URL('./public/app.js', import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-03T03:00:00Z');
const HOUR = 3600_000;

async function fixture(t, { successAt, reportedAt = NOW, lang = 'zh-Hant-TW', poolUsage, includeReport = true }) {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const dataDir = await mkdtemp(join(tmpdir(), 'status-backup-display-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  await writeFile(join(dataDir, 'heartbeats.json'), JSON.stringify({ [skyServerBackupHeartbeat.id]: successAt }));
  const heartbeats = (await createHeartbeats({ dataDir, config: [skyServerBackupHeartbeat] })).items();
  const agents = {
    'ggss-nas': {
      receivedAt: new Date(NOW).toISOString(),
      items: [{
        id: 'pool-usage', name: 'Storage pool', kind: 'Host metric', up: poolUsage < 90,
        detail: `${poolUsage}% used (warn at 90%; QTS locks the volume near 99%)`,
      }],
    },
    'sky-server': {
      receivedAt: new Date(reportedAt).toISOString(),
      items: includeReport ? [{
        id: 'backup-reliability', name: 'SSD + NAS backup reliability · ROOT', kind: 'Backup health', up: false,
        detail: 'ROOT A+NAS · incomplete: DB restore, local/NAS free space',
      }] : [],
    },
  };
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, { addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {} } });
    return elements.get(id);
  };
  const document = {
    documentElement: { lang, dataset: {} },
    getElementById: element, querySelectorAll: () => [], querySelector: () => null, addEventListener() {},
  };
  // Use the shipped rendering functions without a browser, server or agent.
  runInNewContext(app + '\nrenderJobs(data); renderInfrastructure(data, remoteItems(data.agents), { checked: true });', {
    document, data: { heartbeats, agents, services: [] }, Date, matchMedia: () => ({}),
    IntersectionObserver: class {}, fetch: () => new Promise(() => {}), setInterval() {},
  });
  return {
    heartbeat: heartbeats[0], html: element('jobs-list').innerHTML,
    count: element('jobs-total').textContent, remote: element('remote-list').innerHTML,
  };
}

test('newer root success leaves an older failing reliability report visible', async (t) => {
  const { heartbeat, html, count, remote } = await fixture(t, {
    successAt: NOW - 60_000, reportedAt: NOW - 120_000, poolUsage: '75.84',
  });
  assert.equal(heartbeat.up, true);
  assert.equal(heartbeat.lastSuccessAt, '2026-12-03T02:59:00.000Z');
  assert.ok(html.includes(`上次收到成功回報 ${new Date(NOW - 60_000).toLocaleString('zh-TW')}`));
  assert.match(html, /成功回報在期限內/);
  assert.match(html, /ROOT 備份可靠性/);
  assert.ok(html.includes(`${new Date(NOW - 120_000).toLocaleString('zh-TW')} 收到檢查回報`));
  assert.match(html, /未通過/);
  assert.match(html, /DB restore, local\/NAS free space/);
  assert.equal(count, '1/1');
  assert.match(remote, /class="warn" style="width:75\.84%"/);
});

test('overdue success, a stale failure and low pool headroom remain visible', async (t) => {
  const { heartbeat, html, remote } = await fixture(t, {
    successAt: NOW - 506 * HOUR, reportedAt: NOW - HOUR, lang: 'en', poolUsage: '90.00',
  });
  assert.equal(heartbeat.up, false);
  assert.match(html, /Last success received/);
  assert.match(html, /Success overdue/);
  assert.match(html, /Current status unknown/);
  assert.match(html, /Previous report failed/);
  assert.match(html, /DB restore, local\/NAS free space/);
  assert.match(remote, /class="bad" style="width:90%"/);
});

test('missing reliability evidence does not inherit a fresh success status', async (t) => {
  const { heartbeat, html } = await fixture(t, { successAt: NOW - HOUR, includeReport: false, poolUsage: '50.00' });
  assert.equal(heartbeat.up, true);
  assert.match(html, /目前狀態不明/);
  assert.match(html, /尚未收到有效檢查回報/);
});
