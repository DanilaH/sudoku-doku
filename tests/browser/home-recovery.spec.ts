import {test,expect} from '@playwright/test';
import { firstEasy } from './first-easy';

test('home previews, difficulty, notes lesson and modal keyboard', async({page})=>{
 await page.goto('/');
 for(const width of [360,390,1280]) {
  await page.setViewportSize({width,height:844});
  await expect(page.getByRole('button',{name:'Начать лёгкую партию'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(page.locator('.board-preview button')).toHaveCount(0);
  await page.screenshot({path:`artifacts/home-05-${width}.png`,fullPage:true});
 }
 await expect(page.locator('.home-medal, .bank-progress')).toHaveCount(0);
 await page.getByRole('button',{name:'Выбрать сложность'}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.locator('.difficulty-list button')).toHaveCount(3);
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.locator('.home')).toBeVisible();
 await page.locator('.new-game .choose-difficulty').click();
 await page.getByRole('button',{name:'Лёгкий',exact:true}).click();
 await expect(page.locator('.start-instruction')).toBeVisible();
 await page.getByRole('button',{name:'На главную',exact:true}).click();
 await expect(page.locator('.saved-overview')).toContainText('Осталось 38 клеток');
 await expect(page.locator('.session-progress')).toHaveCount(0);
 await page.getByRole('button',{name:'Новая игра'}).click();
 await page.getByRole('button',{name:'Средний',exact:true}).click();
 await expect(page.getByText('Заменить текущую партию?')).toBeVisible();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Как играть',exact:true}).click();
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'Дальше'}).click();
 await page.getByRole('button',{name:'Учебная пустая клетка'}).click();
 await expect(page.locator('.lesson-digit')).toBeDisabled();
 await page.getByRole('button',{name:'Заметки',exact:true}).click();
 await page.locator('.lesson-digit').click();
 await expect(page.locator('.lesson-note')).toHaveText('3');
 await page.locator('.lesson-digit').click();
 await expect(page.getByText('Готово: заметка удалена')).toBeVisible();
});

test.describe('Mobile home', () => {
  test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

  test('one tap starts easy, the preview survives a daily game and a reload', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-20T12:00:00'));
    await page.goto('/');
    const back = page.getByRole('button', { name: 'На главную', exact: true });
    const play = page.getByRole('button', { name: 'Начать лёгкую партию' });
    const resume = page.getByRole('button', { name: 'Продолжить партию' });
    const preview = page.locator('.board-preview span');
    const expected = [...firstEasy.givens].map(d => d === '0' ? '' : d);

    await play.tap();
    await expect(page.locator('.board .cell')).toHaveText(expected);
    await page.locator('[data-cell="65"]').tap();
    await page.getByRole('button', { name: 'Ввести 3', exact: true }).tap();
    expected[65] = '3';
    await back.tap();

    await expect(play).toHaveCount(0);
    await expect(resume).toBeInViewport();
    await expect(page.locator('.saved-overview')).toContainText('Осталось 37 клеток');
    await expect(preview).toHaveText(expected);
    await expect(page.locator('.board-preview button')).toHaveCount(0);
    await page.getByRole('button', { name: 'Играть сегодня' }).tap();
    await expect(page.locator('.game-heading')).toContainText('2026-10-20');
    await back.tap();
    await expect(page.locator('.save-status')).toHaveText('Сохранено');
    await page.reload();

    await expect(page.getByRole('button', { name: 'Продолжить задачу дня' })).toBeInViewport();
    await expect(preview).toHaveText(expected);
    await expect(page.locator('.saved-overview')).toContainText('Осталось 37 клеток');
    await page.screenshot({ path: 'artifacts/home-saved-daily.png' });
    await resume.tap();
    await expect(page.locator('.board .cell')).toHaveText(expected);
    await expect(page.locator('.game-heading')).not.toContainText('2026-10-20');
  });
});
