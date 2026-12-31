import { test, expect } from "@playwright/test";
import {firstEasy as puzzle} from "./first-easy";

test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

test("the last key cannot dismiss the win, and a completed digit stays unavailable", async ({page}) => {
  await page.goto("/");
  await page.locator(".new-game .primary").tap();
  // End with R5C9=2, where this key coincides with the next-board action.
  await page.evaluate(async solution => {
    const tap = (selector:string) => document.querySelector<HTMLButtonElement>(selector)!.click();
    for (const el of document.querySelectorAll<HTMLButtonElement>(".cell.entry")) {
      const i = Number(el.dataset.cell);
      if (i === 44) continue;
      el.click();
      await Promise.resolve();
      tap('[aria-label="Ввести '+solution[i]+'"]');
      await Promise.resolve();
    }
  }, puzzle.solution);
  await page.locator('[data-cell="44"]').tap();
  await expect(page.getByLabel("Ввести 9",{exact:true})).toBeDisabled();
  await page.keyboard.press("9");
  await expect(page.locator('[data-cell="44"]')).toHaveText("");
  const k = (await page.getByLabel("Ввести 2",{exact:true}).boundingBox())!;
  const tap = () => page.touchscreen.tap(k.x+k.width/2,k.y+k.height/2);
  await tap();
  await tap();
  await expect(page.locator(".result-caption")).toHaveText("Все цифры вписаны вами");
  await page.locator(".result .primary").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".board .entry")).toHaveCount(42);
});

test("undo marks the actual cell and redo does not celebrate it again", async ({page}) => {
  await page.goto("/");
  await page.locator(".new-game .primary").tap();
  await page.locator('[data-cell="65"]').tap();
  await page.getByLabel("Ввести 3",{exact:true}).tap();
  await page.locator('[data-cell="80"]').tap();
  const feedback = await page.evaluate(async ()=>{
    function snapshot() {
      return [document.querySelector<HTMLElement>('.history-changed')?.dataset.cell,
        document.querySelector('.group-complete') !== null,
        document.querySelector('.cell.selected')?.getAttribute('data-cell')];
    }
    document.querySelector<HTMLButtonElement>('.tools button')!.click();
    await Promise.resolve();
    const first = snapshot();
    document.querySelector<HTMLButtonElement>('.secondary-tools > button')!.click();
    await Promise.resolve();
    return [first,snapshot()];
  });
  expect(feedback).toEqual([["65",false,"80"],["65",false,"80"]]);
  await expect(page.locator('.entered-digit')).toHaveText("3");
});
