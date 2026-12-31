import { test, expect, type Page } from '@playwright/test';
import { firstEasy } from './first-easy';

async function trace(page: Page) {
  await page.addInitScript(() => {
    const signals: string[] = [];
    Object.assign(window, {
      signals,
      sudokuStartup: {
        mark(stage: string, detail = '') { signals.push(detail ? stage + ':' + detail : stage); },
        finish() { signals.push('finish'); },
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { signals: string[] }).signals);
}

test('first board, trusted selection and saved input are distinct across resumes', async ({page}) => {
  const events = await trace(page);
  await page.goto('/');
  await expect.poll(events).toContain('ready:home_fresh');
  expect(await events()).not.toContain('board');
  await page.locator('.new-game .primary').click();
  await page.locator('.difficulty-list button').first().click();
  await expect.poll(events).toContain('board');
  const first = firstEasy.givens.indexOf('0');
  const second = firstEasy.givens.indexOf('0', first + 1);
  await page.locator(`[data-cell="${first}"]`).click();
  await expect.poll(events).toContain('tap');
  await page.locator('.tools button').nth(2).click();
  await page.locator('[aria-label="Ввести 3"]').click();
  await expect(page.locator('.note-present').first()).toBeVisible();
  expect(await events()).not.toContain('finish');
  await page.locator('.tools button').nth(2).click();
  await page.locator(`[aria-label="Ввести ${firstEasy.solution[first]}"]`).click();
  await expect.poll(events).toContain('move:correct');
  await page.locator('.top button').first().click();
  await page.locator('.continue').click();
  await page.locator(`[data-cell="${second}"]`).click();
  await page.locator('[aria-label="Ввести 3"]').click();
  await expect(page.locator(`[data-cell="${second}"]`)).toHaveText('3');
  expect(await events()).toEqual([
    'phase:modules', 'phase:platform', 'phase:storage', 'phase:content', 'phase:render',
    'ready:home_fresh', 'request:normal', 'board', 'tap', 'move:correct', 'finish',
  ]);
  await page.reload();
  await expect.poll(events).toContain('ready:home_restored');
  await page.locator('.continue').click();
  await expect.poll(events).toContain('board');
  expect(await events()).toContain('request:resume');
});

test('direct daily launch does not depend on a normal game', async ({page}) => {
  const events = await trace(page);
  await page.goto('/');
  await page.locator('.daily-panel .primary').click();
  await expect.poll(events).toContain('board');
  expect(await events()).toContain('request:daily');
});

test('unreadable storage never reports a ready game', async ({page}) => {
  const events = await trace(page);
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new Error('test-only-private-message'); };
  });
  await page.goto('/');
  await expect(page.getByText('Повторить загрузку')).toBeVisible();
  expect(await events()).toEqual(['phase:modules', 'phase:platform', 'phase:storage', 'error:load_failed']);
});

test('classic preloader reports only a classified failure before module execution', async ({page}) => {
  await page.evaluate(() => {
    const signals: object[] = [];
    Object.assign(window, {
      signals,
      Capacitor: {
        getPlatform: () => 'android',
        nativePromise: (_: string, method: string, data: object) => {
          signals.push({ method, ...data });
          return Promise.resolve();
        },
      },
    });
  });
  await page.addScriptTag({path:'public/startup.js'});
  const signals = await page.evaluate(() => {
    const error = new SyntaxError('sensitive value');
    error.stack = 'trace https://localhost/assets/index-xyz.js:1:250';
    window.dispatchEvent(new ErrorEvent('error', {error}));
    window.sudokuStartup!.finish();
    window.dispatchEvent(new ErrorEvent('error', {error}));
    return (window as unknown as { signals: object[] }).signals;
  });
  expect(signals).toEqual([
    {method: 'mark', stage: 'js', detail: expect.stringMatching(/^(native|limited|random_values)\+clone$/)},
    {method: 'mark', stage: 'error', detail: 'syntax@1:250'},
  ]);
});
