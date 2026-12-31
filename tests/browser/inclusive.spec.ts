import {test,expect} from '@playwright/test';

test('named controls and keyboard navigation survive pause and reduced motion',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const start=page.getByRole('button',{name:'Начать лёгкую партию'});
  await start.focus();
  await page.keyboard.press('Enter');
  const group=page.getByRole('group',{name:'Поле судоку 9 на 9'});
  await expect(group.getByRole('button')).toHaveCount(81);
  const cell=group.getByRole('button',{name:/Строка 8, столбец 3, /});
  await expect(cell).toHaveAccessibleName(/пусто/);
  await cell.focus();
  await page.keyboard.press('Enter');
  await expect(cell).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('3');
  await expect(cell).toHaveAccessibleName(/цифра 3/);
  await page.getByRole('button',{name:'Пауза',exact:true}).click();
  await expect(group).toHaveCount(0);
  const resume=page.getByRole('button',{name:'Продолжить',exact:true});
  await resume.focus();
  await page.keyboard.press('Enter');
  await expect(cell).toBeEnabled();
  await page.getByRole('button',{name:'Подсказка',exact:true}).click();
  await expect(page.locator('.guide-panel [role=status]')).toBeVisible();
  expect(await page.locator('button:visible').evaluateAll(buttons=>buttons.filter(b=>
    !(b.textContent?.trim()||b.getAttribute('aria-label')||b.getAttribute('aria-labelledby'))).length)).toBe(0);
});
