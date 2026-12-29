import test from 'node:test';
import assert from 'node:assert/strict';
import { recordHistory, pruneHistory, summarizeHistory, HISTORY_BINS } from './history.mjs';

const HOUR = 3_600_000;

test('recordHistory keeps only the last 24 hours per monitor', () => {
  const now = Date.now();
  const history = { web: [{ t: now - 25 * HOUR, up: true }, { t: now - HOUR, up: false }] };
  recordHistory(history, [{ id: 'web', up: true }, { id: 'api', up: false }], now);
  assert.deepEqual(history.web.map((point) => point.up), [false, true]);
  assert.deepEqual(history.api, [{ t: now, up: false }]);
});

test('pruneHistory removes monitors with no recent points', () => {
  const now = Date.now();
  const history = { stale: [{ t: now - 30 * HOUR, up: true }], live: [{ t: now - HOUR, up: true }] };
  pruneHistory(history, now);
  assert.deepEqual(Object.keys(history), ['live']);
});

test('summarizeHistory bins points into a compact 48-slot string with uptime', () => {
  const now = Date.now();
  const history = {
    web: [
      { t: now - 23.5 * HOUR, up: true },
      { t: now - 12 * HOUR, up: true },
      { t: now - 12 * HOUR + 60_000, up: false },
      { t: now - 1_000, up: true },
    ],
    old: [{ t: now - 48 * HOUR, up: true }],
  };
  const summary = summarizeHistory(history, now);
  assert.equal(summary.old, undefined);
  assert.equal(summary.web.bars.length, HISTORY_BINS);
  assert.equal(summary.web.bars[1], '1');
  assert.equal(summary.web.bars[24], '2');
  assert.equal(summary.web.bars[47], '1');
  assert.equal(summary.web.bars[10], '0');
  assert.equal(summary.web.checks, 4);
  assert.equal(summary.web.uptime, 75);
});

test('public history describes the latest failed samples without retaining diagnostics', () => {
  const now = Date.now();
  const history = {};
  const probe = { id: 'web', url: 'https://example.org/private', up: false, statusCode: 503, detail: 'private text' };
  const record = (minutes, result) => recordHistory(history, [{ ...probe, ...result }], now - minutes * 60_000);
  record(10, {});
  record(9, { up: true });
  record(4, {});
  record(3, { statusCode: 200, detail: 'Missing text: private keyword' });
  const result = () => summarizeHistory(history, now).web.latestFailure;
  assert.deepEqual(result(), { firstAt: now - 240_000, lastAt: now - 180_000, nextPassAt: null, count: 2, kind: 'content' });
  record(2.5, { statusCode: 502, detail: 'Missing text: private keyword' });
  assert.equal(result().kind, 502, 'an HTTP error page also lacks the keyword');
  record(2, { up: true });
  assert.equal(result().nextPassAt, now - 120_000);
  assert.doesNotMatch(JSON.stringify(history), /private/);
  assert.equal(history.web[0].kind, 503);
  for (const [detail, kind] of [['Timed out', 'timeout'], ['DNS resolution failed', 'dns'], ['Unreachable', 'unreachable'], ['other', 'unknown']]) {
    record(1, { detail, statusCode: null });
    assert.equal(result().kind, kind);
  }
});

test('history keeps the cause of each failed body check across recovery and reordering', () => {
  const now = Date.now();
  const history = {};
  const target = { name: 'Example', url: 'https://example.org', up: false, statusCode: 403, detail: 'Missing text: private keyword' };
  const items = [
    { ...target, id: 'allowed', acceptedStatuses: [200, 403] },
    { ...target, id: 'denied', acceptedStatuses: [200] },
    { ...target, id: 'unexpected', acceptedStatuses: [204], statusCode: 200, detail: 'Unexpected text: private keyword' },
  ];
  recordHistory(history, items, now);
  recordHistory(history, items.toReversed().map(({ id }) => ({ id, up: true })), now + 60_000);
  const summary = summarizeHistory(history, now + 60_000);
  for (const [id, kind] of Object.entries({ allowed: 'content', denied: 403, unexpected: 200 })) {
    assert.deepEqual(summary[id].latestFailure, { kind, count: 1, firstAt: now, lastAt: now, nextPassAt: now + 60_000 });
    assert.equal(summary[id].uptime, 50);
  }
  assert.doesNotMatch(JSON.stringify(history), /private|example\.org|acceptedStatuses/);
});

test('legacy samples and non-public failures do not claim a recorded cause', () => {
  const now = Date.now();
  const history = { legacy: [{ t: now - 60_000, up: false }] };
  recordHistory(history, [{ id: 'remote', up: false, statusCode: 500 }], now);
  for (const entry of Object.values(summarizeHistory(history, now))) {
    assert.equal(entry.latestFailure, undefined);
    assert.equal(entry.bars.at(-1), '2');
  }
});
