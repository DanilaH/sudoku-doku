import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {initialState,newGame,withGame} from '../../src/core/game';

for (const action of ['no response','closed while paused'] as const) {
  test('result ad, '+action, async ({page})=>{
    const g=newGame(JSON.parse(readFileSync('bank/puzzles-v1.jsonl','utf8').split('\n')[0]));
    const cell=g.givens.indexOf(0);
    g.entries=g.givens.map((d,i)=>d||i===cell ? 0 : g.solution[i]);
    const saved=withGame(initialState(),g);
    saved.results.push({gameId:'earlier',puzzleId:'earlier',difficulty:'EASY',activeMs:100,hints:0,completedAt:100,replay:false});
    saved.ads.firstCompleted=true;
    await page.clock.install();
    await page.addInitScript(s=>localStorage.setItem('sudoku-doku-v1',JSON.stringify(s)),saved);
    await page.route('**/sdk.js',route=>route.fulfill({contentType:'application/javascript',body:`
      const events={};
      window.YaGames={init:async()=>({
        on:(key,handle)=>{events[key]=handle}, off:()=>{},
        features:{LoadingAPI:{ready(){}}},
        adv:{showBannerAdv(){},hideBannerAdv(){},showFullscreenAdv({callbacks}){
          window.openAd=()=>{callbacks.onOpen();events.game_api_pause()};
          window.closeAd=()=>callbacks.onClose(true);
          window.resumeGame=()=>events.game_api_resume();
        }}
      })};
    `}));
    await page.goto('/');
    await page.locator('.continue').click();
    await page.locator('[data-cell="'+cell+'"]').click();
    await page.getByRole('button',{name:'Ввести '+g.solution[cell],exact:true}).click();
    await page.locator('.result .primary').click();
    await page.waitForFunction(()=>!!(window as any).openAd);
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sudoku-doku-v1')!));
    if(action==='closed while paused'){
      await page.evaluate(()=>(window as any).openAd());
      await page.clock.fastForward(180000);
      await expect(page.locator('.result .primary')).toBeDisabled();
      await page.evaluate(()=>(window as any).closeAd());
      await expect.poll(async()=>(await read()).ads.impressions.length).toBe(1);
      expect((await read()).normal.id).toBe(g.id);
      await page.evaluate(()=>(window as any).resumeGame());
    } else await page.clock.fastForward(180000);
    await expect(page.locator('.board .entry').first()).toBeEnabled();
    const next=await read();
    expect(next.normal.id).not.toBe(g.id);
    await page.evaluate(()=>{(window as any).closeAd(); (window as any).resumeGame()});
    expect((await read()).normal.id).toBe(next.normal.id);
    expect((await read()).ads.impressions).toHaveLength(action==='closed while paused'?1:0);
  });
}
