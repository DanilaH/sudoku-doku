import { expect, test, type Page } from '@playwright/test';
import { initialState } from '../../src/core/game';

const key = 'sudoku-doku-v1';

async function sdk(page: Page, onStorage: string) {
  await page.route('**/sdk.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      window.handlers = {};
      window.trace = [];
      window.YaGames = { init: async () => ({
        getStorage: async () => {
          trace.push(typeof handlers.game_api_pause === 'function' ? 'subscribed' : 'missed');
          ${onStorage}
          return sessionStorage;
        },
        on: (name, fn) => { handlers[name] = fn },
        off: name => { delete handlers[name] },
        features: {
          LoadingAPI: { ready() {
            const button = document.querySelector('.new-game .primary');
            trace.push(button?.getBoundingClientRect().height ? 'menu' : 'too early');
          } },
          GameplayAPI: { start: () => trace.push('start'), stop: () => trace.push('stop') },
        },
        adv: { showBannerAdv: async () => {}, hideBannerAdv: async () => {} }
      }) };
    `,
  }));
}

test('SDK pause during storage survives startup, ready follows the menu and browser storage may be denied', async ({ page }) => {
  await sdk(page, 'handlers.game_api_pause?.();');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.goto('/');
  await expect(page.locator('.new-game .primary')).toBeVisible();
  const trace = () => page.evaluate(() => (window as any).trace);
  await expect.poll(trace).toEqual(['subscribed', 'menu']);
  await page.locator('.new-game .primary').click();
  await expect(page.locator('.pause-cover')).toBeVisible();
  expect(await trace()).not.toContain('start');
  await page.evaluate(() => (window as any).handlers.game_api_resume());
  await expect(page.locator('.pause-cover')).toHaveCount(0);
  await expect.poll(trace).toEqual(['subscribed', 'menu', 'start']);
  await expect.poll(() => page.evaluate(k => !!sessionStorage.getItem(k), key)).toBe(true);
  await page.reload();
  await expect(page.locator('.continue')).toBeVisible();
});

test('migrates a validated legacy guest into the SDK and preserves fallback progress', async ({ page }) => {
  const state = { ...initialState(), profile: { name: 'Старый профиль', updatedAt: 12 } };
  await page.addInitScript(({ key, state }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
  }, { key, state });
  await sdk(page, '');
  await page.goto('/');
  await expect(page.locator('.home-profile')).toContainText('Старый профиль');
  expect(await page.evaluate(k => JSON.parse(sessionStorage.getItem(k)!), key)).toEqual(state);
  await page.locator('.new-game .primary').click();
  await expect(page.locator('.board')).toBeVisible();
  await expect.poll(() => page.evaluate(k =>
    JSON.parse(localStorage.getItem(k)!).normal?.id === JSON.parse(sessionStorage.getItem(k)!).normal?.id &&
      !!JSON.parse(sessionStorage.getItem(k)!).normal, key)).toBe(true);
  await page.route('**/sdk.js', route => route.abort());
  await page.reload();
  await expect(page.locator('.continue')).toBeVisible();
});

test('SDK storage rejection leaves local guest play available', async ({ page }) => {
  await sdk(page, 'throw new Error("no bridge");');
  await page.goto('/');
  await page.locator('.new-game .primary').click();
  await expect(page.locator('.board')).toBeVisible();
  await expect.poll(() => page.evaluate(k => !!localStorage.getItem(k), key)).toBe(true);
});

test('back-to-back SDK pause and resume leave the active timer running', async ({ page }) => {
  await page.clock.install();
  await sdk(page, '');
  await page.goto('/');
  await page.locator('.new-game .primary').click();
  const timer = page.locator('[aria-label="Активное время"]');
  await expect(timer).toBeVisible();
  await page.evaluate(() => {
    const {handlers} = window as any;
    handlers.game_api_pause();
    handlers.game_api_resume();
  });
  const before = await timer.textContent();
  await page.clock.fastForward(4000);
  await expect(timer).not.toHaveText(before!);
  await expect(page.locator('.board .entry').first()).toBeEnabled();
});
