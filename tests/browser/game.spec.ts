import {test,expect} from '@playwright/test';
import {firstEasy as p} from './first-easy';
test('play, notes, undo, restore, pause, hint and themes',async({page})=>{
 const failures:string[]=[];page.on('pageerror',e=>failures.push(e.message));
 await page.goto('/');await expect(page.getByRole('button',{name:'Новая игра'})).toBeVisible();
 await page.screenshot({path:'artifacts/home-light.png',fullPage:true});
 await page.getByRole('button',{name:'Новая игра'}).click();await page.getByRole("button", {name:"Лёгкий",exact:true}).click();
 const c=p.givens.indexOf('0');
 await page.locator(`[data-cell="${c}"]`).click();await page.getByRole('button',{name:'Заметки',exact:true}).click();await page.getByRole('button',{name:'Ввести 3',exact:true}).click();await expect(page.locator(`[data-cell="${c}"] .notes`)).toContainText('3');
 await page.getByRole('button',{name:'Отмена',exact:true}).click();await expect(page.locator(`[data-cell="${c}"] .notes`)).not.toContainText('3');await page.getByRole('button',{name:'Повтор',exact:true}).click();await page.getByRole('button',{name:'Заметки',exact:true}).click();await page.getByRole('button',{name:`Ввести ${p.solution[c]}`,exact:true}).click();
 await expect(page.getByText('Сохранено',{exact:true})).toBeAttached();await page.reload();await page.getByRole('button',{name:'Продолжить партию'}).click();await expect(page.locator(`[data-cell="${c}"]`)).toHaveText(p.solution[c]);
 await page.getByRole('button',{name:'Пауза',exact:true}).click();await expect(page.getByText('Время остановлено')).toBeVisible();const timer=await page.locator('.clock>span').textContent();await page.waitForTimeout(1200);expect(await page.locator('.clock>span').textContent()).toBe(timer);await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await page.getByRole('button',{name:'Подсказка',exact:true}).click();
 const guide=page.locator('.guide-panel');
 const entered=page.locator('.board .entered-digit');
 await expect(guide).toBeVisible();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(entered).toHaveCount(1);
 await page.screenshot({path:'artifacts/hint.png',fullPage:true});
 await guide.getByRole('button',{name:'Показать ответ',exact:true}).click();
 await expect(entered).toHaveCount(1);
 await guide.getByRole('button',{name:'Применить подсказку',exact:true}).click();
 await expect(guide).toBeHidden();
 await expect(entered).toHaveCount(2);
 await page.getByRole('button',{name:'Отмена',exact:true}).click();
 await expect(entered).toHaveCount(1);
 await expect(page.locator(`[data-cell="${c}"]`)).toHaveText(p.solution[c]);
 await page.screenshot({path:'artifacts/game-light.png',fullPage:true});await page.getByRole('button',{name:'На главную',exact:true}).click();await page.getByRole('button',{name:'Настройки',exact:true}).last().click();await page.getByRole('button',{name:'Тёмное',exact:true}).click();await page.getByRole('button',{name:'На главную',exact:true}).click();await page.getByRole('button',{name:'Продолжить партию'}).click();await page.screenshot({path:'artifacts/game-dark.png',fullPage:true});
 expect(failures).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});
test('completion persists once, offline works, replacement is explicit',async({page,context})=>{
 test.setTimeout(120000); // Full puzzle: Playwright waits for every button animation to settle.
 await page.goto('/');await page.getByRole('button',{name:'Новая игра'}).click();await page.getByRole("button", {name:"Лёгкий",exact:true}).click();
 await expect(page.locator('.board .cell')).toHaveText([...p.givens].map(d=>d==='0'?'':d));
 await expect(page.locator('.board .cell.entry')).toHaveCount(38);
 await page.getByRole('button',{name:'На главную',exact:true}).click();await page.getByRole('button',{name:'Новая игра'}).click();await page.getByRole("button", {name:"Лёгкий",exact:true}).click();await expect(page.getByText('Заменить текущую партию?')).toBeVisible();await page.getByRole('button',{name:'Отмена',exact:true}).click();await page.getByRole('button',{name:'Продолжить партию'}).click();
 await context.setOffline(true);for(let c=0;c<81;c++)if(p.givens[c]==='0'){await page.locator(`[data-cell="${c}"]`).click();await page.getByRole('button',{name:`Ввести ${p.solution[c]}`,exact:true}).click()}
 await expect(page.getByRole('heading',{name:'Судоку решено'})).toBeVisible();await expect(page.getByRole('button',{name:'Следующая задача →'})).toBeInViewport();await page.screenshot({path:'artifacts/result.png',fullPage:true});await page.getByRole('button',{name:'На главную',exact:true}).last().click();await page.getByRole('button',{name:'Статистика',exact:true}).click();await expect(page.locator('.stats-metrics > div:first-child dd')).toHaveText('1');await context.setOffline(false);await page.reload();await page.getByRole('button',{name:'Статистика',exact:true}).click();await expect(page.locator('.stats-metrics > div:first-child dd')).toHaveText('1');
});
test('compact and landscape layout have no horizontal overflow',async({page})=>{for(const viewport of [{width:360,height:640},{width:844,height:390}]){await page.setViewportSize(viewport);await page.goto('/');await page.getByRole('button',{name:'Новая игра'}).waitFor();if(await page.getByRole('button',{name:'Продолжить партию'}).count())await page.getByRole('button',{name:'Продолжить партию'}).click();else {await page.getByRole('button',{name:'Новая игра'}).click();await page.getByRole("button", {name:"Лёгкий",exact:true}).click();}expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);const board=await page.locator('.board').boundingBox();expect(board!.width).toBeGreaterThanOrEqual(viewport.height<viewport.width?230:270);if(viewport.height<viewport.width)expect(board!.y+board!.height).toBeLessThanOrEqual(viewport.height);const key=await page.getByRole('button',{name:'Ввести 1',exact:true}).boundingBox();expect(key!.width).toBeGreaterThanOrEqual(48);expect(key!.height).toBeGreaterThanOrEqual(viewport.height<viewport.width?44:48);if(viewport.height>viewport.width)expect(await page.locator('.numpad').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight)).toBe(true);await page.screenshot({path:`artifacts/game-${viewport.width}.png`,fullPage:true});await page.getByRole('button',{name:'На главную',exact:true}).click();await page.getByRole('button',{name:'Настройки',exact:true}).last().click();await page.getByRole('button',{name:'На главную',exact:true}).click()}});
test('another tab cannot overwrite a running save',async({page,context})=>{await page.goto('/');await page.getByRole('button',{name:'Новая игра'}).waitFor();const second=await context.newPage();await second.goto('/');await expect(second.getByText('Игра уже открыта в другой вкладке.',{exact:false})).toBeVisible();await second.close()});
test('unsupported save is preserved and never reset',async({page})=>{await page.goto('/');await page.getByRole('button',{name:'Новая игра'}).waitFor();await page.evaluate(async()=>{await new Promise<void>((resolve,reject)=>{const r=indexedDB.open('sudoku-doku',1);r.onsuccess=()=>{const db=r.result,t=db.transaction('state','readwrite');t.objectStore('state').put('{"version":999,"keep":"original"}','root');t.oncomplete=()=>{db.close();resolve()};t.onerror=()=>reject(t.error)}})});await page.reload();await expect(page.getByText('Не удалось прочитать сохранение. Данные не удалены. Попробуйте загрузить их снова.',{exact:true})).toBeVisible();const value=await page.evaluate(async()=>await new Promise(resolve=>{const r=indexedDB.open('sudoku-doku',1);r.onsuccess=()=>{const db=r.result,t=db.transaction('state','readonly'),q=t.objectStore('state').get('root');q.onsuccess=()=>{resolve(q.result);db.close()}}}));expect(value).toBe('{"version":999,"keep":"original"}')});
