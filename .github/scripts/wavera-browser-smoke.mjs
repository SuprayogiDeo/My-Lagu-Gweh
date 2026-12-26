import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const site = 'https://suprayogideo.github.io/My-Lagu-Gweh/';
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 }
];

const browser = await chromium.launch({ headless: true });
const report = [];

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: 'reduce'
    });
    const page = await context.newPage();
    const pageErrors = [];
    let themeCssStatus = null;

    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/wavera.css')) themeCssStatus = response.status();
    });

    const response = await page.goto(site + '?browser-smoke=1', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    assert(response && response.ok(), `Site returned HTTP ${response?.status()}`);

    await page.waitForFunction(() => document.title === 'WAVERA', { timeout: 30000 });
    await page.locator('link[href*="wavera.css"]').waitFor({ state: 'attached' });
    await page.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor === 'rgb(8, 11, 22)',
      { timeout: 20000 }
    );
    await page.waitForFunction(() => document.querySelectorAll('nav button').length === 6);

    assert.equal(themeCssStatus, 200, 'wavera.css did not load successfully');
    assert.equal(
      await page.locator('meta[name="theme-color"]').getAttribute('content'),
      '#080B16'
    );

    // Exercise the existing navigation and search flow without changing user data.
    await page.locator('nav button[data-tab="favorit"]').click();
    await page.waitForFunction(() => document.querySelector('#judulTab')?.textContent === 'Favorit');

    await page.locator('nav button[data-tab="playlist"]').click();
    await page.waitForFunction(() => document.querySelector('#judulTab')?.textContent === 'Playlist');

    await page.locator('nav button[data-tab="cari"]').click();
    const search = page.locator('#cari');
    await search.waitFor({ state: 'visible' });
    await search.fill('test');
    await page.waitForTimeout(250);

    await page.locator('nav button[data-tab="cutube"]').click();
    await page.waitForFunction(() => document.body.classList.contains('cu-active'));
    assert.equal(await page.locator('#cutubeRoot').isVisible(), true);
    assert.equal(
      await page.locator('#cutubeRoot .cu-player-frame iframe').count(),
      0,
      'CuTube unexpectedly opened a video automatically'
    );

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    assert.equal(overflow, false, `${viewport.name} layout has horizontal page overflow`);
    assert.deepEqual(pageErrors, [], `Uncaught browser errors: ${pageErrors.join(' | ')}`);

    report.push({
      viewport: viewport.name,
      title: await page.title(),
      themeBackground: await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
      tabs: await page.locator('nav button').count(),
      themeCssStatus,
      pageErrors: pageErrors.length
    });

    await context.close();
  }
} finally {
  await browser.close();
}

console.log('WAVERA post-deploy browser smoke tests passed.');
console.log(JSON.stringify(report, null, 2));
