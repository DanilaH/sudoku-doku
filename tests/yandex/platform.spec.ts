import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {initialState,newGame,withGame} from '../../src/core/game';
const puzzle=JSON.parse(readFileSync('bank/puzzles-v1.jsonl','utf8').split('\n')[0]);
const sdk=`window.sdkEvents=[];window.sdkHandlers={};window.YaGames={init:async()=>({features:{LoadingAPI:{ready:()=>sdkEvents.push('ready')},GameplayAPI:{start:()=>sdkEvents.push('start'),stop:()=>sdkEvents.push('stop')}},adv:{showBannerAdv:async()=>sdkEvents.push('banner'),hideBannerAdv:async()=>sdkEvents.push('hide'),showFullscreenAdv:({callbacks})=>{sdkEvents.push('ad');callbacks.onOpen();callbacks.onClose(true);callbacks.onClose(true)}},on:(n,f)=>{sdkHandlers[n]=f},off:(n)=>{delete sdkHandlers[n]}})};`;
test('SDK markup, pause events, reliable storage and exactly one result ad',async({page})=>{
 await page.route('**/sdk.js',r=>r.fulfill({contentType:'application/javascript',body:sdk}));
 const g=newGame(puzzle),c=g.givens.indexOf(0);g.entries=g.givens.map((d,i)=>d||i===c?0:g.solution[i]);
 const state=initialState();state.current=g;state.normal=g;state.results=[1,2].map(n=>({gameId:`previous-${n}`,puzzleId:`previous-${n}`,difficulty:'EASY',activeMs:100,hints:0,completedAt:100,replay:false}));state.ads.firstCompleted=true;
 await page.addInitScript(s=>localStorage.setItem('sudoku-doku-v1',JSON.stringify(s)),state);
 await page.goto('/');await page.getByRole('button',{name:'Продолжить партию'}).click();
 await expect.poll(()=>page.evaluate(()=>(window as any).sdkEvents.includes('ready'))).toBe(true);
 await expect.poll(()=>page.evaluate(()=>(window as any).sdkEvents.includes('start'))).toBe(true);
 const bannerCalls=()=>page.evaluate(()=>(window as any).sdkEvents.filter((x:string)=>x==='banner'||x==='hide'));
 await expect.poll(bannerCalls).toEqual(['banner']);
 await page.evaluate(async()=>{
   for(let i=0;i<3;i++) {
     window.dispatchEvent(new Event('resize'));
     await new Promise(requestAnimationFrame);
   }
 });
 expect(await bannerCalls()).toEqual(['banner']);
 await page.evaluate(()=>(window as any).sdkHandlers.game_api_pause());await expect(page.getByText('Время остановлено')).toBeVisible();await page.evaluate(()=>(window as any).sdkHandlers.game_api_resume());await expect(page.locator('.pause-cover')).toHaveCount(0);
 await page.locator(`[data-cell="${c}"]`).click();await page.getByRole('button',{name:`Ввести ${g.solution[c]}`,exact:true}).click();await expect(page.getByRole('heading',{name:'Судоку решено'})).toBeVisible();await expect(page.getByText('Сохранено',{exact:true})).toBeAttached();
 await page.evaluate(()=>{const btn=document.querySelector<HTMLButtonElement>('.result .text-button')!;btn.click();btn.click()});await expect(page.locator('.new-game .primary')).toBeVisible();await expect(page.locator('.continue')).toHaveCount(0);expect(await page.evaluate(()=>(window as any).sdkEvents.filter((s:string)=>s==='ad').length)).toBe(1);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('sudoku-doku-v1')!));expect(saved.results).toHaveLength(3);expect(saved.ads.impressions).toHaveLength(1);
});
test('SDK download failure still allows a local game',async({page})=>{await page.route('**/sdk.js',r=>r.abort());await page.goto('/');await page.getByRole('button',{name:'Начать лёгкую партию'}).click();await expect(page.locator('.board')).toBeVisible();await expect(page.getByText('Сохранено',{exact:true})).toBeAttached();expect(await page.evaluate(()=>Boolean(localStorage.getItem('sudoku-doku-v1')))).toBe(true)});
for (const exit of ['header', 'result'] as const) {
 test('reopening a finished day never requests ads after leaving via '+exit, async ({page})=>{
   await page.route('**/sdk.js',r=>r.fulfill({contentType:'application/javascript',body:sdk}));
   await page.clock.install({time:new Date('2026-10-19T12:00:00')});
   const daily=JSON.parse(readFileSync('bank/daily-v2.jsonl','utf8').split('\n')[0]);
   const game={...newGame(daily,false,'daily-v2-2026-10-19'),dailyDate:'2026-10-19'};
   const cell=game.givens.indexOf(0);
   game.entries=game.givens.map((digit,i)=>digit||i===cell ? 0 : game.solution[i]);
   const previous=newGame(puzzle);
   previous.completed=true;
   previous.entries=previous.givens.map((d,i)=>d?0:previous.solution[i]);
   const state=withGame(withGame(initialState(),previous),game);
   await page.addInitScript(s=>localStorage.setItem('sudoku-doku-v1',JSON.stringify(s)),state);
   await page.goto('/');
   const requests=()=>page.evaluate(()=>(window as any).sdkEvents.filter((s:string)=>s==='ad').length);
   const home=page.locator('.result .text-button').last();
   const day=page.locator('.daily-action');
   await day.click();
   await page.locator('[data-cell="'+cell+'"]').click();
   await page.getByRole('button',{name:'Ввести '+game.solution[cell],exact:true}).click();
   await expect(page.locator('.result .primary')).toBeEnabled();
   if(exit==='header') await page.locator('.top button').first().click();
   else await home.click();
   await expect(day).toBeVisible();
   const expected=exit==='header'?0:1;
   expect(await requests()).toBe(expected);
   // Both exits from an old result must bypass ads even after the five-minute cap.
   for(const action of [home,page.locator('.result .primary')]){
     await page.clock.fastForward(310000);
     await day.click();
     await expect(page.locator('.result')).toBeVisible();
     await action.click();
     await expect(page.locator('.result')).toHaveCount(0);
     expect(await requests()).toBe(expected);
   }
   await expect(page.locator('.board .entry').first()).toBeEnabled();
   const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('sudoku-doku-v1')!));
   expect(saved.results).toHaveLength(2);
   expect(saved.ads.impressions).toHaveLength(expected);
 });
}

const accountsSDK=sdk.replace('features:{',`getPlayer:async()=>({isAuthorized:()=>Boolean(window.user),getUniqueID:()=>window.user,getName:()=>window.user==='a'?'Данила':'Второй игрок',getData:async()=>{if(window.networkFailure)throw Error('offline');return {dokuProfile:window.cloud[window.user]}},setData:async(data)=>{if(window.networkFailure)throw Error('offline');window.cloud[window.user]=data.dokuProfile}}),auth:{openAuthDialog:async()=>{window.authCalls++;if(window.cancelAuth)throw Error('cancel');window.user='a'}},features:{`);
test('optional login, guest transfer, separate accounts, network failure and another device',async({page,browser})=>{
 await page.route('**/sdk.js',r=>r.fulfill({contentType:'application/javascript',body:`window.user=null;window.authCalls=0;window.cloud={};${accountsSDK}`}));
 const s=initialState();s.profile={name:'Мой ник',updatedAt:123};s.results=[{gameId:'guest-completed',puzzleId:puzzle.puzzle_id,difficulty:puzzle.difficulty,activeMs:12000,hints:0,completedAt:12,replay:false}];
 await page.addInitScript(s=>localStorage.setItem('sudoku-doku-v1',JSON.stringify(s)),s);
 await page.goto('/');await page.getByRole('button',{name:'Профиль',exact:true}).click();
 expect(await page.evaluate(()=>(window as any).authCalls)).toBe(0);
 await page.evaluate(()=>(window as any).cancelAuth=true);await page.getByRole('button',{name:'Подключить облачное сохранение'}).click();await expect(page.locator('.profile-status')).toContainText('недоступно');await expect(page.locator('.stats-metrics dd').first()).toHaveText('1');
 await page.evaluate(()=>(window as any).cancelAuth=false);await page.getByRole('button',{name:'Подключить облачное сохранение'}).click();await expect(page.locator('.profile-status')).toHaveText('Сохранено в облаке');
 const cloud=await page.evaluate(()=>(window as any).cloud.a);
 await page.getByRole('button',{name:'Синхронизировать',exact:true}).click();await expect(page.locator('.profile-status')).toHaveText('Сохранено в облаке');await expect(page.locator('.stats-metrics dd').first()).toHaveText('1');
 await page.evaluate(()=>(window as any).networkFailure=true);await page.getByRole('button',{name:'Синхронизировать',exact:true}).click();await expect(page.locator('.profile-status')).toContainText('на устройстве');await expect(page.locator('.stats-metrics dd').first()).toHaveText('1');
 await page.evaluate(()=>{(window as any).networkFailure=false;(window as any).user='b'});await page.getByRole('button',{name:'Синхронизировать',exact:true}).click();await expect(page.locator('.profile-status')).toContainText('Аккаунт изменился');
 await page.getByRole('button',{name:'Подключить другой аккаунт платформы'}).click();await expect(page.locator('.profile-status')).toHaveText('Сохранено в облаке');await expect(page.locator('.stats-metrics dd').first()).toHaveText('0');
 await page.getByRole('button',{name:'Играть как гость'}).click();await expect(page.getByText('Локальный профиль')).toBeVisible();await expect(page.locator('.stats-metrics dd').first()).toHaveText('0');
 const context=await browser.newContext(),other=await context.newPage();await other.route('**/sdk.js',r=>r.fulfill({contentType:'application/javascript',body:`window.user='a';window.authCalls=0;window.cloud={a:${JSON.stringify(cloud)}};${accountsSDK}`}));await other.goto('http://127.0.0.1:5180');await other.getByRole('button',{name:'Профиль',exact:true}).click();await other.getByRole('button',{name:'Подключить облачное сохранение'}).click();await expect(other.locator('.profile-status')).toHaveText('Сохранено в облаке');await expect(other.locator('.stats-metrics dd').first()).toHaveText('1');await context.close();
});
test('slow automatic cloud read never blocks starting a game or replaces active play',async({page})=>{
 const delayed=accountsSDK.replace("getData:async()=>{", "getData:async()=>{if(window.slowCloud)await new Promise(r=>setTimeout(r,4000));");
 await page.route('**/sdk.js',r=>r.fulfill({contentType:'application/javascript',body:`window.user='a';window.authCalls=0;window.cloud={};${delayed}`}));
 await page.goto('/');await page.getByRole('button',{name:'Профиль',exact:true}).click();await page.getByRole('button',{name:'Подключить облачное сохранение'}).click();await expect(page.locator('.profile-status')).toHaveText('Сохранено в облаке');
 await page.evaluate(()=>(window as any).slowCloud=true);await page.getByRole('button',{name:'На главную',exact:true}).click();await page.waitForTimeout(1800);
 await page.getByRole('button',{name:'Начать лёгкую партию'}).click();await expect(page.locator('.board')).toBeVisible();await page.waitForTimeout(4000);await expect(page.locator('.board')).toBeVisible();await expect(page.locator('.pause-cover')).toHaveCount(0);
});
