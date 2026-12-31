// Load both production outputs as shipped, without Vite's dev module server.
// The stub observes Yandex boot order. Hosted SDK, ads and cloud still need Draft.
import assert from 'node:assert/strict';
import {resolve, sep} from 'node:path';
import {chromium} from '@playwright/test';

const sdk = `
  window.calls = [];
  const listeners = {};
  window.YaGames = {init: async () => ({
    features: {
      LoadingAPI: {ready() {
        const button = document.querySelector('.new-game .primary:not(:disabled)');
        const rect = button?.getBoundingClientRect();
        calls.push({canStart: !!(rect?.width && rect.height),
          subscribed: !!(listeners.game_api_pause && listeners.game_api_resume)});
      }},
      GameplayAPI: {start(){}, stop(){}}
    },
    adv: {showBannerAdv:async()=>{},hideBannerAdv:async()=>{}},
    on: (event, fn) => listeners[event] = fn, off: event => delete listeners[event]
  })};
`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
  args: ['--no-sandbox'],
});
try {
  for (const yandex of [false, true]) {
    const root = resolve(yandex ? 'dist-yandex' : 'dist');
    const origin = 'https://sudoku.test';
    const base = yandex ? '/' : '/sudoku-doku/';
    const page = await browser.newPage({viewport: {width: 360, height: 640}, isMobile: true, hasTouch: true});
    const errors = [];
    let sdkRequests = 0;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (yandex && url.origin === origin && url.pathname === '/sdk.js') {
        sdkRequests++;
        return route.fulfill({body: sdk, contentType: 'application/javascript'});
      }
      const file = resolve(root, decodeURIComponent(url.pathname.slice(base.length)) || 'index.html');
      if (url.origin !== origin || !url.pathname.startsWith(base) || !file.startsWith(root + sep)) {
        errors.push(url.pathname);
        return route.abort();
      }
      return route.fulfill({path: file});
    });
    await page.goto(origin + base);
    await page.locator('.new-game .primary').waitFor();
    if (yandex) {
      await page.waitForFunction(() => window.calls?.length);
      assert.deepEqual(await page.evaluate(() => window.calls), [{canStart: true, subscribed: true}]);
    }
    assert.equal(sdkRequests, Number(yandex));
    await page.locator('.new-game .primary').tap();
    await page.locator('[data-cell="65"]').tap();
    await page.locator('[aria-label="Ввести 3"]').tap();
    await page.locator('.entered-digit').waitFor();
    await page.waitForFunction(() => document.querySelector('.save-status').textContent === 'Сохранено');
    await page.reload();
    await page.locator('.continue').tap();
    assert.equal(await page.locator('[data-cell="65"]').innerText(), '3');
    assert.deepEqual(errors, []);
    console.log(root, 'boot, first input, saved game and reload passed');
    await page.close();
  }
} finally {
  await browser.close();
}
