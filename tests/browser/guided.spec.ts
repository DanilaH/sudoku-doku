import { test, expect, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("/");
  await page.locator(".new-game .primary").click();
  await page.locator(".difficulty-list button").first().click();
}
const ask = (page: Page) => page.getByRole("button", { name: "Подсказка", exact: true }).click();
const number = (page: Page, d: number) => page.locator(`[aria-label="Ввести ${d}"]`).click();

test("first manual practice, repeated request and similar move on another square", async ({ page }) => {
  await start(page);
  await ask(page);
  const panel = page.locator(".guide-panel");
  await expect(panel).toContainText("нижнем левом квадрате");
  await expect(page.locator(".guide-area")).toHaveCount(9);
  await expect(page.locator(".guide-focus")).toHaveCount(0);
  await expect(page.locator(".cell.selected")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await ask(page);
  await expect(panel).toHaveAttribute("data-stage", "reason");
  await page.locator('[data-cell="65"]').click();
  await number(page, 3);
  await expect(panel).toBeHidden();
  await expect(page.locator(".guide-area")).toHaveCount(0);
  await ask(page);
  await expect(panel).toHaveAttribute("data-stage", "prompt");
  await expect(panel).toContainText("нижнем правом квадрате");
  await page.locator(".guide-skip").click();
  await expect(page.locator(".cell.selected")).toHaveAttribute("data-cell", "80");
  await expect(page.locator(".board .entered-digit")).toHaveCount(1);
  await number(page, 4);
  await expect(page.locator(".board .entered-digit")).toHaveCount(2);
  await expect(panel).toBeHidden();
  await expect(page.locator(".save-status")).toHaveText("Сохранено");
  await page.reload();
  await page.locator(".continue").click();
  await expect(page.locator(".board .entered-digit")).toHaveCount(2);
});

test("replace rather than restart, explain a choice, undo an automated move", async ({ page }) => {
  await start(page);
  for (const blanks of [42, 44]) {
    await page.locator(".top button").first().click();
    await page.locator(".new-game .primary.secondary").click();
    await page.locator(".difficulty-list button").first().click();
    await page.getByRole("button", { name: "Заменить и начать" }).click();
    await expect(page.locator(".cell.entry")).toHaveCount(blanks);
  }
  await ask(page);
  await page.locator(".guide-primary").click();
  await expect(page.locator('[data-cell="51"] s')).toHaveText("6");
  await expect(page.locator(".guide-focus")).toHaveText("6");
  for (const [width, height] of [[320, 568], [360, 640], [568, 320], [740, 360], [390, 844]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [".board", ".guide-panel", ".numpad"].every(selector => {
        const r = document.querySelector(selector)!.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }))).toBe(true);
  }
  await page.screenshot({ path: "artifacts/choice.png" });
  await page.locator(".guide-primary").click();
  await page.locator(".guide-primary").click();
  await expect(page.locator('[data-cell="51"]')).toHaveText("3");
  await page.locator(".tools button").first().click();
  await expect(page.locator('[data-cell="51"]')).toHaveText("");
  await expect(page.locator(".guide-marks")).toHaveCount(0);
});
