// Optional browser regression check. Install Playwright and its Chromium locally,
// then run `node scripts/check-dashboard.mjs`. No server, probes or credentials.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 }, reducedMotion: 'reduce',
      hasTouch: width < 768, isMobile: width < 768, timezoneId: 'Asia/Taipei',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(4000);
    const now = Date.parse('2026-11-13T04:00:00Z');
    await page.clock.setFixedTime(now);
    const target = { id: 'demo', name: 'Example', url: 'https://example.org', up: true, latencyMs: 120 };
    const data = {
      checkedAt: new Date(now).toISOString(), targets: [target],
      history24h: { demo: { bars: '0' + '1'.repeat(46) + '2', uptime: 99.999 } },
      agents: { sample: { receivedAt: new Date(now - 30_000).toISOString(), items: [{ id: 'disk', name: 'Disk', up: true }] } },
      services: Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: 'Service ' + i, up: true })),
    };
    let snapshot = null;
    await page.route('**/*', (route) => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin !== 'https://status.test') return route.abort();
      if (pathname === '/api/status') return route.fulfill(snapshot ? { json: snapshot } : { status: 503 });
      const path = fileURLToPath(new URL('../public/' + (pathname === '/' ? 'index.html' : pathname.slice(1)), import.meta.url));
      return route.fulfill({ path });
    });
    await page.goto('https://status.test/');
    await page.waitForSelector('.hero.offline');
    assert.equal(await page.locator('.site-nav').isVisible(), false);
    await page.click('#lang-toggle');
    assert.equal(await page.textContent('#global-title'), 'Status data unavailable');
    async function update(next) {
      snapshot = next;
      await page.click('#refresh');
      await page.waitForSelector('#refresh:not([aria-disabled])');
      assert.deepEqual(errors, []);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await update({ checkedAt: null, targets: [], services: [] });
    assert.equal(await page.textContent('#global-title'), 'Waiting for first checks');
    await update({ checkedAt: data.checkedAt, targets: [], services: [] });
    assert.equal(await page.textContent('#global-title'), 'No monitoring data');
    const restricted = { ...target, statusCode: 403, detail: 'Forbidden', acceptedStatuses: [200, 403] };
    await update({ ...data, targets: [restricted] });
    assert.equal(await page.textContent('#product-demo .pill'), 'Restricted');
    assert.match(await page.textContent('#product-demo .monitor-name'), /HTTP 403/);
    assert.equal(await page.textContent('#global-title'), 'All checks passed');
    assert.match(await page.textContent('#global-detail'), /1 endpoint with restricted access/);
    assert.equal(await page.textContent('#summary-public'), '1 / 1');
    assert.equal(await page.textContent('.stat-tile:has(#summary-public) .tile-label'), 'Probes passed');
    assert.match(await page.textContent('#product-demo .uptime'), /Pass rate/);
    assert.match(await page.textContent('#product-demo .history-detail'), /Pass rate/);
    assert.equal(await page.locator('#recoveries').isVisible(), false);
    await page.click('#lang-toggle');
    assert.equal(await page.textContent('#product-demo .pill'), '存取受限');
    await page.click('#lang-toggle');
    await update({ ...data, targets: [
      { ...restricted, statusCode: 401, acceptedStatuses: [401], group: 'Products' },
      { ...target, id: 'other', group: 'Operations' },
    ] });
    assert.equal(await page.textContent('#product-demo .pill'), 'Restricted');
    assert.match(await page.textContent('#product-list .group-title'), /1\/1 probes passed/);
    await update({ ...data, targets: [{ ...restricted, up: false }] });
    assert.equal(await page.textContent('#product-demo .pill'), 'Unavailable');
    assert.match(await page.textContent('#attention'), /HTTP 403/);
    await update({ ...data, targets: [{ ...restricted, degraded: true, degradedReason: 'Slow' }] });
    assert.equal(await page.textContent('#product-demo .pill'), 'Degraded');
    assert.match(await page.textContent('#product-demo .monitor-name'), /HTTP 403.*Restricted.*Slow/);
    await update({ ...data, targets: [restricted], certificates: [
      { host: 'example.org', ok: false, error: 'certificate has expired' },
    ] });
    assert.equal(await page.textContent('#product-demo .pill'), 'TLS expired');
    assert.match(await page.textContent('#global-detail'), /1 endpoint with restricted access/);
    assert.equal(await page.textContent('[data-i18n="legendUp"]'), 'Probe passed');
    // Opening history at the bottom edge must reveal it without losing the toggle.
    await update({ ...data, targets: Array.from({ length: 10 }, (_, i) => ({ ...target, id: 'edge-' + i })) });
    const edge = page.locator('#product-edge-9 .history-toggle');
    await edge.focus();
    await edge.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('#product-edge-9 .history-detail').evaluate((el) =>
      !el.hidden && el.getBoundingClientRect().bottom <= innerHeight));
    assert.ok(await edge.evaluate((el) => el === document.activeElement &&
      el.getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom));
    await update(data);
    assert.equal(await page.textContent('#global-title'), 'All systems operational');
    assert.equal(await page.locator('#mobile-clock').isVisible(), width <= 1080);
    if (width <= 900) {
      assert.equal(await page.textContent('#mobile-clock'), '12:00');
    }
    assert.equal(await page.locator('.site-nav a:visible').count(), 3);
    assert.equal(await page.locator('.bars i').count(), 48);
    assert.equal(await page.locator('.latency').isVisible(), true);
    assert.equal(await page.textContent('.uptime strong'), '99.99%');
    const history = page.locator('.history-toggle');
    assert.match(await history.innerText(), /1 affected interval · 1 interval without data/);
    assert.match(await history.innerText(), /History/);
    await page.locator('#recoveries button').press('Enter');
    assert.equal(await history.getAttribute('aria-expanded'), 'true');
    assert.ok(await history.evaluate((el) => el === document.activeElement));
    assert.match(await page.textContent('.history-detail'), /Only intervals were saved/);
    await update({ ...data, history24h: { demo: { ...data.history24h.demo, latestFailure: {
      kind: 502, firstAt: now - 180_000, lastAt: now - 120_000, count: 2, nextPassAt: now - 60_000,
    } } } });
    assert.match(await page.textContent('.failure-run'), /Failed samples.*11:57.*11:58.*2 consecutive failed checks.*HTTP 502.*11:59/);
    assert.match(await page.textContent('#recoveries'), /11:57.*11:58.*11:59/);
    assert.match(await page.textContent('.history-caption'), /11\/12.*12:00.*11\/13.*12:00/);
    assert.ok(await page.locator('.history-detail > .failure-run:first-child').isVisible());
    await update({ ...data, targets: [{ ...target, up: false }], history24h: { demo: {
      ...data.history24h.demo, latestFailure: {
        // The server saves samples just after it stamps checkedAt.
        kind: 'timeout', firstAt: now - 180_000, lastAt: now + 5, count: 4, nextPassAt: null,
      },
    } } });
    assert.match(await page.textContent('#attention .since'), /11:57–12:00.*Failed samples span 3 min/);
    assert.equal(await page.locator('#recoveries').isVisible(), false);
    await update({ ...data, targets: [{ ...target, degraded: true }] });
    assert.equal(await page.locator('#recoveries').isVisible(), false);
    assert.equal(await page.textContent('#summary-public'), '1 / 1');
    assert.match(await page.textContent('#global-detail'), /1 public endpoint available.*1 responding slowly/);
    assert.equal(await page.locator('#meter-public .warn').count(), 1);
    assert.equal(await page.textContent('#summary-public + .tile-note'), '1 slow');
    await update(data);
    await history.press('Enter');
    await history.press('Enter');
    assert.equal(await page.locator('.history-detail li').count(), 2);
    await page.click('#docker-list .more');
    assert.equal(await page.locator('#docker-list .row:visible').count(), 12);
    const row = await page.evaluate(() => document.activeElement.textContent);
    await page.evaluate(() => refresh());
    assert.equal(await page.evaluate(() => document.activeElement.textContent), row);
    await page.clock.setFixedTime(now + 240_000);
    await update(null);
    assert.equal(await page.locator('#attention-section').isVisible(), false);
    assert.equal(await page.textContent('#remote-total'), '1/1');
    await page.clock.setFixedTime(now);
    assert.equal(await page.textContent('#global-title'), 'Unable to refresh status');
    const incident = { ...data, targets: [{ ...target, up: false, statusCode: 502, detail: 'Bad Gateway' }] };
    const review = page.locator('#review-issues');
    for (const last of [null, { ...incident, checkedAt: new Date(now - 240_000).toISOString() }]) {
      await update(incident);
      assert.equal(await review.textContent(), 'Review active issues');
      await update(last);
      assert.equal(await review.textContent(), 'Last known issues');
      assert.equal(await page.evaluate(() => document.querySelector('#refresh').offsetTop - document.querySelector('#review-issues').offsetTop), 0);
      await page.click('#lang-toggle');
      assert.equal(await review.textContent(), '查看上次待處理項目');
      await page.click('#lang-toggle');
      await review.press('Enter');
      assert.equal(await page.evaluate(() => location.hash), '#attention-section');
    }
    await update(data);
    await update(null);
    assert.equal(await page.getAttribute('#summary', 'aria-describedby'), 'state-time');
    assert.equal(await page.locator('#products .snapshot-tag:visible').count(), 1);
    assert.doesNotMatch(await page.textContent('.monitor .pill'), /Last known/);
    assert.match(await page.textContent('#state-time'), /Last successful snapshot/);
    assert.equal(await page.locator('#recoveries').isVisible(), false);
    assert.equal(await page.locator('.history-detail').isVisible(), true);
    await update({ ...data, checkedAt: new Date(now - 240_000).toISOString() });
    assert.equal(await page.textContent('#global-title'), 'Status data out of date');
    assert.match(await page.textContent('#global-detail'), /4 min ago/);
    await page.clock.setFixedTime(now + 480_000);
    await page.evaluate(() => renderClock());
    assert.match(await page.textContent('#global-detail'), /12 min ago/);
    await page.clock.setFixedTime(now);
    await update({ ...data, history24h: { demo: { bars: '1'.repeat(48), uptime: 100 } } });
    await history.press('Enter');
    assert.equal(await page.locator('.bars').isVisible(), width > 740);
    assert.ok(await page.locator('.latency').isVisible());
    await history.press('Enter');
    assert.ok(await page.locator('.bars').isVisible());
    const silent = { host: 'Shared', receivedAt: new Date(now - 200_000).toISOString(), items: [{ id: 'disk', name: 'Disk', up: true }] };
    await update({ ...data, checkedAt: new Date(now - 45_000).toISOString(),
      agents: { silent, current: { ...data.agents.sample, host: silent.host } } });
    assert.equal(await page.textContent('#global-title'), 'Some monitoring data is unavailable');
    assert.equal(await page.textContent('#remote-total'), '1/2');
    assert.equal(await page.locator('#attention a.unknown').count(), 1);
    await page.locator('#attention a.unknown').press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'check-remote-silent:disk');
    const checks = ['probe', 'telemetry'].map((name) => ({ id: 'gateway:Node:' + name, name, up: false, detail: name }));
    const gatewayNode = { name: 'Node', enabled: true, agent: 'silent', reportFresh: false, listeners: [], aliases: [], checks };
    await update({ ...data, agents: { silent }, gateway: { hosts: [gatewayNode], checks } });
    assert.equal(await page.locator('.host-alert a').count(), 3);
    assert.equal(await page.locator('.host-alert .unknown').count(), 1);
    const offlineLink = page.locator('.host-alert a:has(.unknown)');
    await offlineLink.focus();
    await page.clock.setFixedTime(now + 60_000);
    await page.evaluate(() => refresh());
    assert.ok(await offlineLink.evaluate((el) => el === document.activeElement));
    await page.clock.setFixedTime(now);
    assert.equal(await page.textContent('#summary-remote + .tile-note'), '1 unknown');
    assert.equal(await page.textContent('#summary-gateway + .tile-note'), '2 down');
    assert.equal(await page.locator('#ops-status').isVisible(), false);
    assert.doesNotMatch(await page.textContent('#global-detail'), /AI gateway/);
    assert.equal(await page.locator('.host-alert small').filter({ hasText: 'AI gateway' }).count(), 2);
    assert.match(await page.textContent('.host-alert'), /Start unknown/);
    assert.equal(await page.textContent('#summary-gateway'), '0 / 2');
    await update({ ...data, agents: { silent }, gateway: { hosts: [{ ...gatewayNode, agent: 'other' }], checks } });
    assert.equal(await page.locator('.host-alert a').count(), 2);
    await update({ ...data, agents: { silent }, gateway: { hosts: [gatewayNode, { ...gatewayNode, agent: 'other', checks: [] }], checks } });
    assert.equal(await page.locator('.host-alert').count(), 0);
    assert.equal(await page.locator('#attention > a.unknown').count(), 1);
    await page.clock.setFixedTime(now + 3_600_000);
    await update(null);
    assert.equal(await page.locator('#attention .unknown .since').count(), 0);
    await page.clock.setFixedTime(now);
    const failures = ['A', 'B', 'C', 'D', 'E', 'F', 'F', 'G'].map((detail, index) =>
      ({ ...target, id: 'issue-' + index, name: 'Demo ' + index, up: false, detail }));
    await update({ ...data, targets: [target, ...failures] });
    await page.click('#attention .more');
    await page.evaluate(() => refresh());
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('details[open] li').count(), 2);
    // A new failure joins the group, then one and finally two members recover.
    const member = page.locator('#attention a[href="#product-issue-6"]');
    await member.focus();
    // This member changes error and leaves the original group, which stays open.
    snapshot = { ...data, targets: failures.slice(5).map((item, index) => ({
      ...item, detail: index === 1 ? 'HTTP 503' : 'F',
    })) };
    await page.evaluate(() => refresh());
    assert.ok(await member.evaluate((el) => document.activeElement === el && !el.closest('details')));
    assert.equal(await page.locator('#attention details[open] li').count(), 2);
    for (const others of [[5, 7], [7], []]) {
      snapshot = { ...data, targets: failures.map((item, i) => ({
        ...item, detail: 'F', up: i !== 6 && !others.includes(i),
      })) };
      await page.evaluate(() => refresh());
      assert.ok(await member.evaluate((el) => document.activeElement === el));
      assert.equal(await page.locator('#attention details[open] li').count(), others.length ? others.length + 1 : 0);
    }
    await update({ ...data, targets: failures.slice(5, 7) });
    await page.locator('#attention summary').focus();
    snapshot = { ...data, targets: [failures[6]] };
    await page.evaluate(() => refresh());
    assert.ok(await member.evaluate((el) => document.activeElement === el));
    await update({ ...data, services: [], errors: ['Docker status temporarily unavailable'] });
    assert.equal(await page.textContent('#global-title'), 'Some monitoring data is unavailable');
    assert.equal(await page.textContent('#summary-docker + .tile-note'), 'Unknown');
    await update({ ...data, certificates: [
      { host: 'a.example', ok: true, daysRemaining: -1, validTo: 'Nov 12 20:00:00 2026 GMT' },
      { host: 'b.example', ok: true, daysRemaining: 0 },
    ] });
    assert.match(await page.textContent('#global-detail'), /expired certificate may block HTTPS/);
    assert.match(await page.textContent('#global-title'), /HTTPS certificate expired/);
    assert.match(await page.textContent('#global-detail'), /passing probe does not guarantee browser access/);
    assert.equal(await page.locator('#attention .expired').count(), 1);
    assert.match(await page.textContent('#summary-public + .tile-note'), /TLS expired/);
    assert.match(await page.textContent('#attention'), /Expired on 2026-11-13/);
    assert.deepEqual(await page.locator('#cert-list .row-right').allTextContents(), ['Expired', 'Under 24 h']);
    await update({ ...data, certificates: [
      { host: 'expired.example', ok: false, error: 'certificate has expired' },
      { host: 'timeout.example', ok: false, error: 'Timed out' },
    ] });
    assert.equal(await page.locator('#attention .alert').count(), 1);
    assert.match(await page.textContent('#cert-list .row:first-child'), /may block HTTPS/);
    assert.match(await page.textContent('#global-detail'), /expired.example.*Certificate expired. Date unconfirmed/);
    await page.click('#attention a');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'check-cert-expired.example');
    // A delayed job reported late in the list moves first and retains focus across a poll or reload.
    const heartbeats = Array.from({ length: 12 }, (_, i) => ({
      id: '工作 ' + i, name: 'Worker ' + i, up: i !== 10, detail: i === 10 ? 'Late' : 'OK',
    }));
    Object.assign(heartbeats[10], { periodSeconds: 300, detail: 'Late · last ping 19 min ago (expected every 5 min)' });
    await update({ ...data, heartbeats, maintenance: { reason: 'Demo <b>notice</b>' } });
    assert.match(await page.textContent('#maintenance-notice'), /Demo <b>notice<\/b>.*unclear/);
    assert.equal(await page.locator('#maintenance-notice b').count(), 0);
    assert.match(await page.textContent('#ops-status'), /1 missed check-in/);
    assert.match(await page.textContent('#attention'), /Late\s+About 14 min past the scheduled check-in/);
    assert.doesNotMatch(await page.textContent('#attention'), /Down/);
    assert.deepEqual(await page.evaluate(() => [
      jobTiming({ detail: 'Late · last ping 19m ago', periodSeconds: 300, graceSeconds: 120 }),
      jobTiming({ detail: 'Late · last ping 1h 5m ago', deadlineSeconds: 3600 }),
      jobTiming({ detail: 'Late · last ping 59s ago', deadlineSeconds: 50 }),
      jobTiming({ detail: 'No ping received yet', periodSeconds: 60 }),
    ]), ['About 12 min overdue', 'About 5 min overdue', '', '']);
    await update({ ...data, heartbeats });
    assert.equal(await page.locator('#maintenance-notice').isVisible(), false);
    const late = page.locator('#jobs-list .row').first();
    assert.match(await late.innerText(), /Worker 10/);
    assert.equal(await late.isVisible(), true);
    await page.locator('#attention a').press('Enter');
    for (const step of ['link', 'poll', 'reload']) {
      if (step === 'poll') await page.evaluate(() => refresh());
      if (step === 'reload') await page.reload();
      await late.waitFor({ state: 'visible' });
      assert.match(await late.locator('.destination').innerText(), /Heartbeat.*11\/12 jobs on time/i);
      assert.match(await late.innerText(), /About 14 min past the scheduled check-in/);
      assert.equal((await late.innerText()).match(/every 5 min/g)?.length, 1);
      assert.match(await page.textContent('#attention'), /expected every 5 min/);
      assert.ok(await late.evaluate((el) => document.activeElement === el &&
        el.getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
        el.getBoundingClientRect().bottom <= innerHeight), step);
    }
    // A partially visible job grows without moving in the list. Polling must not recenter it.
    const nearFold = await late.evaluate((el) => {
      scrollBy({ top: el.getBoundingClientRect().top - innerHeight + 24, behavior: 'instant' });
      return el.getBoundingClientRect().top;
    });
    snapshot = { ...data, heartbeats: heartbeats.map((job) => job.up ? job : {
      ...job, detail: job.detail + ' additional context'.repeat(20),
    }) };
    await page.evaluate(() => refresh());
    // Native scroll anchoring can change scrollY as the alert above grows.
    assert.ok(Math.abs(await late.evaluate((el) => el.getBoundingClientRect().top) - nearFold) <= 1);
    // Moving one slot up while still partly visible should not jump to the center.
    const taller = snapshot.heartbeats;
    const extra = { id: 'extra', name: 'Other job', up: false, detail: 'Missing' };
    snapshot = { ...data, heartbeats: [extra, ...taller] };
    await page.evaluate(() => refresh());
    const job = page.locator('[id="check-job-工作 10"]');
    await job.evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - innerHeight + 24, behavior: 'instant' }));
    snapshot = { ...data, heartbeats: [...taller, extra] };
    await page.evaluate(() => refresh());
    assert.ok(await job.evaluate((el) => el === document.activeElement &&
      el.getBoundingClientRect().top > innerHeight / 2 && el.getBoundingClientRect().top < innerHeight));
    // The shorter recovered row sorts into the folded rows. Keep it open, focused and in view.
    snapshot = { ...data, heartbeats: heartbeats.map((job) => ({ ...job, up: true, detail: 'OK' })) };
    const recovered = job;
    const held = () => recovered.evaluate((el) => document.activeElement === el &&
      el.getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
      el.getBoundingClientRect().bottom <= innerHeight);
    await page.evaluate(() => refresh());
    assert.ok(await held(), 'recovered');
    assert.equal(await page.locator('#jobs-list .row:visible').count(), 12);
    // Later polls leave the reader's scroll position and any focus they moved alone.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.evaluate(() => refresh());
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.ok(await recovered.evaluate((el) => el === document.activeElement));
    await page.locator('#refresh').focus();
    await page.evaluate(() => refresh());
    assert.deepEqual(await page.evaluate(() => [document.activeElement.id, scrollY]), ['refresh', 0]);
    await page.click('#docker-list .more');
    await page.locator('.history-toggle').press('Enter');
    await update({ ...data, targets: [{ ...target, up: false, detail: 'Timeout' }], uptime: { demo: { d30: { uptime: 100 } } } });
    assert.equal(await page.textContent('.uptime strong'), '99.99%');
    await page.click('#attention a');
    assert.equal(await page.evaluate(() => location.hash), '#product-demo');
    await page.click('#lang-toggle');
    assert.equal(await page.locator('.history-detail').isVisible(), true);
    assert.equal(await page.locator('#docker-list .row:visible').count(), 12);
    await page.click('#docker-list .more');
    assert.equal(await page.locator('#docker-list .row:visible').count(), 8);
    assert.deepEqual(errors, []);
    const list = ['72% quota left', '72.5% quota left', 'Quota unknown', 'Quota used up · resumes when the window resets']
      .map((detail, i) => ({ label: 'Account ' + i, detail, remainingPercent: [72, 72.5, null, 0][i], up: true }));
    const host = { name: 'Node', enabled: true, reportFresh: true, accounts: { fresh: true, list }, listeners: [], aliases: [], checks: [] };
    await update({ ...data, gateway: { hosts: [host], checks: [] } });
    const gateway = await page.textContent('#gateway-hosts');
    for (const phrase of ['剩餘 72%', '剩餘 72.5%', '額度未知', '額度已用完']) assert.ok(gateway.includes(phrase));
    const logins = page.locator('.gateway-logins');
    const loginToggle = logins.locator('summary');
    assert.match(await loginToggle.innerText(), /登入已使用\s*28%、27\.5%、未知、100%/);
    assert.doesNotMatch(await loginToggle.innerText(), /剩餘/);
    assert.match(await loginToggle.innerText(), /時間窗未標明/);
    await loginToggle.press('Enter');
    await page.evaluate(() => refresh());
    assert.ok(await logins.evaluate((el) => el.open));
    assert.ok(await loginToggle.evaluate((el) => el === document.activeElement));
    assert.match(await logins.innerText(), /已使用 28% · 剩餘 72%/);
    await page.click('#lang-toggle');
    assert.ok(await logins.evaluate((el) => el.open));
    assert.match(await loginToggle.innerText(), /Window not stated/);
    await page.click('#lang-toggle');
    await loginToggle.press('Enter');
    const rejected = { ...host, name: 'Node B', accounts: { fresh: true, list: [{ ...list[0], loginRejected: true, up: false }, list[3]] } };
    await update({ ...data, gateway: { hosts: [rejected], checks: [] } });
    assert.ok(await logins.evaluate((el) => el.open));
    await loginToggle.press('Enter');
    await page.evaluate(() => refresh());
    assert.equal(await logins.evaluate((el) => el.open), false);
    const bare = Array.from({ length: 7 }, () => ({ up: true }));
    await update({ ...data, gateway: {
      hosts: ['A', 'B'].map((name) => ({ ...host, name, checks: bare })),
      checks: Array.from({ length: 16 }, (_, i) => ({ id: 'gateway:test-' + i, name: 'Check ' + i, up: true })),
    } });
    assert.deepEqual(await page.locator('#gateway-breakdown dd').allTextContents(), ['16/16', '7/7', '7/7', '2 項']);
    assert.equal(await page.locator('#gateway-breakdown .neutral').count(), 1);
    assert.match(await page.textContent('#gateway-breakdown-text'), /相差 2 項.*無法確認差額來源/);
    assert.equal(await page.locator('#gateway-breakdown :is(.warn, .bad, .unknown)').count(), 0);
    const probe = { id: 'gateway:Node:probe', name: 'Node · listener', up: true, detail: 'OK' };
    const shared = { id: 'gateway:quota:weekly', name: 'Gateway · Weekly', up: false, detail: '93% used' };
    await update({ ...data, gateway: {
      hosts: [{ ...host, checks: [probe] }, { name: 'Retired', enabled: false, checks: [] }],
      checks: [probe, shared],
      usage: { fresh: true, checkedAt: data.checkedAt, windows: [{ id: 'weekly', windowMinutes: 10080, usedPercent: 93 }] },
    } });
    assert.equal(await page.textContent('#summary-gateway'), '1 / 2');
    assert.match(await page.textContent('#gateway-usage-total'), /每週額度.*93%/);
    assert.deepEqual(await page.locator('#gateway-breakdown dd').allTextContents(), ['1/2', '1/1', '0/1']);
    assert.equal(await page.locator('#gateway-breakdown .neutral').count(), 0);
    assert.equal(await page.locator('#gateway-gap').isVisible(), false);
    assert.match(await page.textContent('#gateway-breakdown-note'), /主機檢查 1 項 .*共享檢查 1 項 .*全部 2 項/);
    assert.match(await page.textContent('#attention'), /接近上限/);
    assert.doesNotMatch(await page.textContent('#attention'), /故障/);
    assert.match(await page.textContent('#gateway-failures'), /93%/);
    // The server keeps advisory quota checks up. A warning still needs attention, a normal reading doesn't.
    for (const warning of [true, false]) {
      await update({ ...data, gateway: {
        hosts: [{ ...host, checks: [probe] }], checks: [probe, { ...shared, up: true, advisory: true, warning }],
        usage: { fresh: true, checkedAt: data.checkedAt, windows: [{ id: 'weekly', windowMinutes: 10080, usedPercent: warning ? 93 : 20, warning }] },
      } });
      assert.equal(await page.textContent('#summary-gateway'), warning ? '1 / 2' : '2 / 2');
      assert.equal(await page.locator('#attention a').count(), warning ? 1 : 0);
      if (warning) assert.match(await page.textContent('#attention'), /接近上限/);
      assert.equal(await page.textContent('#global-title'), warning ? '有項目需要留意' : '所有系統運作正常');
    }
    // Backup symptoms stay listed as failing without repeating the backup incident.
    const backups = { host: 'Server', receivedAt: data.checkedAt, items: ['Backup', 'Tag', 'Observer'].map((name) => ({ id: name, name, up: false, detail: name })) };
    await update({ ...data, agents: { server: backups }, relatedChecks: ['server:Tag', 'server:Observer'] });
    assert.equal(await page.locator('#attention a').count(), 1);
    assert.match(await page.textContent('#attention'), /Backup/);
    assert.equal(await page.textContent('#remote-total'), '0/3');
    // The reading is still current, but its reset time has passed.
    const resetAt = (offset) => ({ ...data, gateway: {
      hosts: [{ ...host, checks: [probe] }], checks: [probe, { ...shared, detail: '100% used' }],
      usage: { fresh: true, checkedAt: new Date(now - 720_000).toISOString(), windows: [
        { id: 'weekly', windowMinutes: 300, usedPercent: 100, resetsAt: new Date(now + offset).toISOString() }] },
    } });
    for (const id of ['#attention', '#gateway-usage']) {
      await update(resetAt(-120_000));
      assert.match(await page.textContent(id), /額度已用盡.*原訂 週五 11:58 重置 · 等待新讀數/s);
      assert.doesNotMatch(await page.textContent(id), /分鐘後/);
      await update(resetAt(20_000));
      assert.match(await page.textContent(id), /重置 · 1 分鐘後/);
    }
    await page.click('#lang-toggle');
    await update(resetAt(-120_000));
    assert.match(await page.textContent('#attention'), /Quota exhausted.*Reset was due Fri 11:58 · awaiting a new reading/s);
    await page.click('#lang-toggle');
    await update({ ...data, gateway: {
      hosts: [{ ...host, checks: [probe] }, { name: 'Retired', enabled: false, checks: [] }],
      checks: [probe, shared],
      usage: { fresh: true, checkedAt: data.checkedAt, windows: [{ id: 'weekly', windowMinutes: 10080, usedPercent: 93 }] },
    } });
    const source = page.locator('#gateway-usage-source');
    await source.locator('summary').press('Enter');
    assert.match(await source.innerText(), /7%/);
    await page.locator('#gateway-failure-list a').press('Enter');
    const sharedRow = page.locator('[id="check-gateway-gateway:quota:weekly"]');
    await sharedRow.waitFor({ state: 'visible' });
    await page.evaluate(() => refresh());
    assert.ok(await sharedRow.evaluate((el) => el === document.activeElement && el.getClientRects().length > 0));
    assert.match(await sharedRow.innerText(), /93%/);
    assert.match(await sharedRow.innerText(), /共享檢查/);
    const scope = page.locator('#gateway-scope-toggle');
    const visibleChecks = page.locator('#gateway-check-list .row:visible');
    assert.equal(await visibleChecks.count(), 1);
    assert.ok(await scope.evaluate((el) => el.getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom));
    await scope.press('Enter');
    await page.evaluate(() => refresh());
    assert.equal(await visibleChecks.count(), 2);
    assert.ok(await scope.evaluate((el) => el === document.activeElement));
    assert.ok(await source.evaluate((el) => el.open));
    await scope.press('Enter');
    assert.equal(await visibleChecks.count(), 1);
    const summary = page.locator('#gateway-checks summary');
    await summary.press('Enter');
    await scope.waitFor({ state: 'hidden' });
    await summary.press('Enter');
    assert.equal(await visibleChecks.count(), 2);
    await summary.press('Enter');
    await page.locator('#attention a').press('Enter');
    await sharedRow.waitFor({ state: 'visible' });
    await page.click('#lang-toggle');
    assert.ok(await sharedRow.isVisible());
    assert.equal(await visibleChecks.count(), 1);
    assert.ok(await source.evaluate((el) => el.open));
    await update({ ...data, gateway: {
      hosts: [{ ...host, checks: [{ up: true }] }],
      checks: [probe, { ...shared, id: 'legacy', up: true }],
    } });
    assert.equal(await visibleChecks.count(), 2);
    assert.equal(await scope.isVisible(), false);
    const gap = page.locator('#gateway-gap');
    assert.ok(await gap.isVisible());
    await gap.locator('summary').press('Enter');
    await page.evaluate(() => refresh());
    assert.match(await gap.innerText(), /difference of 1/);
    await update({ ...data, gateway: { hosts: [{ ...host, checks: [{ up: true }] }], checks: [probe] } });
    assert.equal(await gap.isVisible(), false);
    assert.deepEqual(await page.locator('#gateway-check-list .group-title span').allTextContents(), ['Host not confirmed']);
    snapshot = { ...data, targets: [{ ...target, id: '示範 demo' }] };
    await page.goto('https://status.test/#product-' + encodeURIComponent('示範 demo'));
    await page.reload();
    await page.waitForSelector('.monitor');
    assert.equal(await page.evaluate(() => scrollY > 0), true);
    // A pending deep link must not take focus from a control the reader has chosen.
    snapshot = { ...data, heartbeats: heartbeats.map((item) => ({ ...item, up: true })) };
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/status', async (route) => {
      await gate;
      await route.fulfill({ json: snapshot });
    }, { times: 1 });
    await page.goto('https://status.test/?slow#' + encodeURIComponent('check-job-工作 10'), { waitUntil: 'domcontentloaded' });
    await page.locator('#theme-toggle').focus();
    release();
    await recovered.waitFor({ state: 'visible' });
    assert.deepEqual(await page.evaluate(() => [document.activeElement.id, scrollY]), ['theme-toggle', 0]);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Dashboard checks passed at', width);
  }
  const dst = await browser.newPage({ timezoneId: 'America/New_York' });
  await dst.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/status') return route.fulfill({ status: 503 });
    return route.fulfill({ path: fileURLToPath(new URL('../public/' + (pathname === '/' ? 'index.html' : pathname.slice(1)), import.meta.url)) });
  });
  await dst.goto('https://status.test/');
  await dst.click('#lang-toggle');
  const text = await dst.evaluate(() => sinceText({ at: Date.parse('2026-11-01T05:30:00Z') }));
  assert.match(text, /01:30 EDT–01:00 EST/);
  const samples = await dst.evaluate(() => sampleRange(Date.parse('2026-11-01T05:58:00Z'), Date.parse('2026-11-01T06:02:00Z')));
  assert.match(samples, /01:58 EDT–01:02 EST/);
  // Both failures precede the clock change and only the next pass follows it.
  const run = (first, last, pass) => dst.evaluate((times) => {
    const [firstAt, lastAt, nextPassAt] = times.map((at) => at && Date.parse('2026-' + at + ':00Z'));
    const failure = { kind: 502, count: 2, firstAt, lastAt, nextPassAt };
    renderRecoveries({ targets: [{ id: 'demo', name: 'Demo', up: true }], history24h: { demo: { bars: '1'.repeat(47) + '2', latestFailure: failure } } },
      { checked: true, anchor: nextPassAt || lastAt });
    return [failureTimes(failure, dateTime).filter(Boolean).join(' | '), failureSummary({ bars: ['down'], latestFailure: failure }), document.querySelector('#recoveries').textContent];
  }, [first, last, pass]);
  await dst.evaluate(() => { failed = false; });
  for (const text of (await run('11-01T05:58', '11-01T05:59', '11-01T06:00'))) assert.match(text, /01:58–01:59 EDT.*01:00 EST/s);
  for (const text of (await run('11-01T05:59', '11-01T05:59', '11-01T06:00'))) assert.match(text, /01:59 EDT.*01:00 EST/s);
  for (const text of (await run('11-01T05:59', '11-01T06:00', '11-01T06:01'))) assert.match(text, /01:59 EDT–01:00 EST.*01:01 EST/s);
  for (const text of (await run('03-08T06:58', '03-08T06:59', '03-08T07:00'))) assert.match(text, /01:58–01:59 EST.*03:00 EDT/s);
  for (const text of (await run('11-13T05:58', '11-13T05:59', '11-13T06:00'))) assert.doesNotMatch(text, /E[SD]T/);
  await dst.close();
  console.log('Daylight saving transition passed');
} finally {
  await browser.close();
}
