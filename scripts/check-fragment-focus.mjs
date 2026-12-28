// Optional offline Playwright check, using the same setup as check-dashboard.mjs.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(3000);
  const origin = 'https://status.test';
  const data = {
    checkedAt: new Date().toISOString(),
    targets: [{ id: 'demo', name: 'Demo', url: 'https://example.org', up: true, latencyMs: 100 }],
    services: [], agents: {}, gateway: { hosts: [], checks: [] },
    heartbeats: [{ id: 'demo', name: 'Worker', up: false, detail: 'Late' }],
  };
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/status') return route.fulfill({ json: data });
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!['index.html', 'app.js', 'styles.css', 'status-mark.svg'].includes(name)) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL('../public/' + name, import.meta.url)) });
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(origin + '/?width=' + width + '#products');
    await page.waitForSelector('#dashboard:visible');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'products');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#products :focus').count(), 1);
    for (const link of await page.locator('.site-nav a, #review-issues, .stat-tile').all()) {
      const hash = await link.getAttribute('href');
      await link.press('Enter');
      assert.equal(await page.evaluate(() => location.hash), hash);
      assert.equal(await page.evaluate(() => '#' + document.activeElement.id), hash);
      assert.equal(await page.locator(hash).evaluate((el) => el.tabIndex), -1);
    }
  }
} finally {
  await browser.close();
}
