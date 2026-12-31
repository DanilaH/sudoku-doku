import { expect, test, type Page } from "@playwright/test";

const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact:true });

async function play(page: Page, index: number, digit: number) {
  await cell(page, index).click();
  await button(page, "Ввести " + digit).click();
  await expect(cell(page, index)).toHaveText(String(digit));
}

test("early practice offers a quiet question once per technique and leaves the answer to the player", async ({page}) => {
  await page.clock.install();
  await page.goto("/");
  await page.locator(".new-game .primary").click();
  await play(page, 65, 3);
  const cue = page.locator(".practice-cue");
  await page.clock.fastForward(16000);
  await expect(cue).toHaveCount(0);
  await play(page, 80, 4);
  await play(page, 66, 9);
  await button(page, "Пауза").click();
  await page.clock.fastForward(18000);
  await expect(cue).toHaveCount(0);
  await page.locator(".pause-cover button").click();
  await page.clock.fastForward(16000);
  await expect(cue).toContainText("две пропущенные цифры");
  await expect(page.locator(".coach-area")).toHaveCount(9);
  await expect(page.locator(".board .selected, .numpad button:enabled")).toHaveCount(0);
  await page.keyboard.press("7");
  await expect(cell(page,66)).toHaveText("9");
  await expect(page.locator(".entered-digit")).toHaveCount(3);
  await expect(page.locator(".guide-panel")).toHaveCount(0);
  await play(page, 76, 7);
  await expect(cue).toHaveCount(0);
  await play(page, 77, 3);
  await play(page, 41, 9);
  await page.clock.fastForward(16000);
  await expect(cue).toContainText("выделенную клетку");
  await expect(page.locator(".coach-focus")).toHaveCount(1);
  await expect(page.locator(".coach-focus")).toHaveText("");
  await expect(page.locator(".coach-focus")).toHaveAccessibleName(/выделенная клетка/);
  await expect(page.locator(".board .selected, .numpad button:enabled")).toHaveCount(0);
  await cell(page, 0).click();
  await page.clock.fastForward(16000);
  await expect(cue).toHaveCount(0);
});

test("erasing the first mistake restores the opening and a later ambiguous cell is left blank", async ({page}) => {
  await page.goto("/");
  await page.locator(".new-game .primary").click();
  await play(page, 65, 2);
  await button(page, "Стереть").click();
  await expect(page.locator(".opening-cue")).toBeVisible();
  await expect(cell(page,65)).not.toHaveClass(/selected/);
  await play(page, 65, 3);
  await play(page, 1, 8);
  await button(page, "Подсказка").click();
  await button(page, "Объяснить").press("Enter");
  await expect(page.locator(".guide-panel p")).toContainText("6 и 8");
  await button(page, "Как исправить").press("Enter");
  await expect(page.locator(".guide-panel p")).toContainText("оставьте эту клетку пустой");
  await expect(cell(page, 1)).toHaveText("8");
  await button(page, "Стереть ошибку").press("Enter");
  await expect(page.locator(".practice-cue")).toContainText("нижнем правом квадрате");
  await expect(page.locator(".board .selected")).toHaveCount(0);
  await expect(cell(page, 1)).toHaveText("");
  await play(page, 80, 4);
  await expect(page.locator(".practice-cue")).toHaveCount(0);
});
