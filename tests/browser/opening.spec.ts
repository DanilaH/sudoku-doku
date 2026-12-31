import { expect, test, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("/");
  await expect(page.locator(".opening-square span")).toHaveCount(9);
  const menu = await page.locator(".opening-square span").allTextContents();
  await page.locator(".new-game .primary").click();
  const square=page.locator(".board .opening-area");
  await expect(square).toHaveCount(9);
  expect((await square.allTextContents()).map(s => s || "?")).toEqual(menu);
  await expect(page.locator(".opening-cue")).toContainText("Какой цифры не хватает");
  await expect(page.locator(".guide-panel, .entered-digit, .selected")).toHaveCount(0);
}
const cell=(p:Page,c:number)=>p.locator('[data-cell="'+c+'"]');
const key=(p:Page,d:number)=>p.locator('[aria-label="Ввести '+d+'"]');

test("the first box is optional, the other stays unmarked and the prompt never comes back", async ({page})=>{
  await start(page);
  const cue=page.locator(".opening-cue");
  const target=cell(page,65);
  await expect(target).toHaveAccessibleName(/пусто.*нижнем левом квадрате/);
  for (const [width,height] of [[320,568],[568,320],[360,640],[390,844]]) {
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>[".board",".opening-cue",".numpad"].every(s=>{
      const el=document.querySelector(s)!;
      const b=el.getBoundingClientRect();
      return b.top>=0 && b.bottom<=innerHeight+1 && el.scrollHeight<=el.clientHeight+1;
    }))).toBe(true);
  }
  await page.getByRole("button",{name:"Пауза",exact:true}).click();
  await expect(cue).toHaveCount(0);
  await page.locator(".pause-cover button").click();
  await expect(cue).toBeVisible();
  await target.click();
  await expect(cue).toContainText("от 1 до 9");
  await key(page,3).click();
  await expect(target).toHaveText("3");
  await expect(page.locator(".opening-area, .opening-cue, .guide-area")).toHaveCount(0);
  await expect(cell(page,80)).toHaveText("");
  await cell(page,80).click();
  await key(page,4).click();
  await expect(cell(page,80)).toHaveText("4");
  for(let n=0;n<2;n++) await page.locator(".tools button").first().click();
  await expect(target).toHaveText("");
  await expect(cue).toHaveCount(0);
  await expect(page.locator(".save-status")).toHaveText("Сохранено");
  await page.reload();
  await page.locator(".continue").click();
  await expect(target).toBeEnabled();
  await expect(cue).toHaveCount(0);
});

test("choosing a different cell dismisses the cue immediately without forcing a move",async({page})=>{
  await start(page);
  await cell(page,80).click();
  await expect(page.locator(".opening-area, .opening-cue")).toHaveCount(0);
  await key(page,4).click();
  await expect(cell(page,80)).toHaveText("4");
  await expect(cell(page,65)).toHaveText("");
});

test("the first long explanation uses one group of witnesses without revealing the answer",async({page})=>{
  await start(page);
  for (const [index,digit] of [[65,3],[80,4],[66,9],[76,7],[77,3],[41,9]]) {
    await cell(page,index).click();
    await key(page,digit).click();
  }
  await page.getByRole("button",{name:"Подсказка",exact:true}).click();
  const go=page.locator(".guide-primary");
  await go.click();
  await go.click();
  await expect(page.locator(".guide-panel")).toHaveAttribute("data-stage","reason");
  await expect(page.locator(".guide-panel p")).toContainText("Что осталось?");
  await expect(page.locator(".guide-focus.given, .guide-focus .entered-digit")).toHaveCount(4);
  await expect(page.locator(".guide-panel p s")).toHaveText(["4","6","7","9"]);
  await expect(page.locator(".guide-options b")).toHaveText("8");
  await expect(cell(page,26).locator(".guide-question")).toBeVisible();
  await expect(cell(page,26)).toHaveAccessibleName(/пусто.*исключены 4, 6, 7, 9/);
  await expect(go).toHaveAccessibleName("Показать ответ");
  await cell(page,26).click();
  await key(page,8).click();
  await expect(cell(page,26)).toHaveText("8");
  await expect(page.locator(".guide-panel")).toHaveCount(0);
});


test("the menu and board use local Cyrillic and number fonts with motion off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator(".opening-square .missing")).toBeVisible();
  const faces = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts).filter(f => f.family.includes("Golos Text") && f.status === "loaded").length;
  });
  expect(faces).toBeGreaterThanOrEqual(2);
  const question = page.locator(".opening-square .missing");
  const fill = await question.evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(page.locator(".pencil-art")).toHaveCSS("animation-name", "none");
  await question.click();
  const target = cell(page,65);
  await expect(target).toHaveCSS("font-family", /Golos Text/);
  expect(await target.evaluate(el => getComputedStyle(el,"::after").backgroundColor)).toBe(fill);
  await expect(page.locator(".board")).toBeInViewport({ ratio: 0.99 });
});
