import { test, expect, type Locator, type Page } from "@playwright/test";

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

async function twiceInPlace(page: Page, button: Locator) {
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await tap();
}

test("home illustrations share one accessible action and a guide cannot apply on a repeat tap", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Начать лёгкую партию" })).toHaveCount(1);
  await page.locator(".opening-square .missing").tap();
  const hint = page.getByRole("button", { name: "Подсказка", exact: true });
  const target = page.locator('[data-cell="65"]');
  await twiceInPlace(page, hint);
  await expect(page.locator(".guide-panel")).toBeHidden();
  await expect(page.locator(".entered-digit")).toHaveCount(0);
  await hint.tap();
  await expect(page.locator(".guide-panel")).toHaveAttribute("data-stage", "reason");
  await expect(page.locator(".guide-question")).toHaveCount(1);
  await expect(target.locator(".guide-question")).toBeVisible();
  await expect(page.locator(".guide-panel")).toContainText("Нажмите на пустую клетку");
  await target.tap();
  await expect(page.locator(".guide-panel p")).toHaveText("Каждая цифра от 1 до 9 нужна один раз. Впишите пропущенную.");
  await expect(page.getByLabel("Ввести 3", { exact: true })).toBeEnabled();
  await twiceInPlace(page, page.getByRole("button", { name: "Показать ответ" }));
  await expect(page.locator(".entered-digit")).toHaveCount(0);
  await page.getByLabel("Ввести 3", { exact: true }).tap();
  await page.getByRole("button", { name: "На главную" }).tap();
  await expect(page.getByRole("button", { name: "Продолжить партию" })).toHaveCount(1);
  await page.locator(".board-preview").tap();
  await expect(target).toHaveText("3");
});

test("a repeat tap on the hint slot never erases a wrong entry", async ({ page }) => {
  await page.goto("/");
  await page.locator(".new-game .primary").tap();
  const target = page.locator('[data-cell="65"]');
  await target.tap();
  await page.getByLabel("Ввести 1", { exact: true }).tap();
  const hint = page.getByRole("button", { name: "Подсказка", exact: true });
  await twiceInPlace(page, hint);
  await expect(target).toHaveText("1");
  await hint.tap();
  await expect(page.locator(".guide-focus")).toHaveCount(2);
  await expect(page.locator(".guide-panel p")).toContainText("повторяется");
  await page.getByRole("button", { name: "Как исправить" }).tap();
  await expect(target).toHaveText("1");
  await page.getByRole("button", { name: "Стереть ошибку", exact: true }).tap();
  await expect(target).toHaveText("");
});

test("digit-first help keeps the answer separate from applying it on tall screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".new-game .primary").tap();
  await page.getByLabel("Режим ввода", { exact: true }).tap();
  await page.getByRole("button", { name: "Цифра → клетки" }).tap();
  const hint = page.getByRole("button", { name: "Подсказка", exact: true });
  const slot = (await hint.boundingBox())!;
  await hint.tap();
  const panel = page.locator(".guide-panel");
  const position = panel.locator(".guide-position");
  await expect(position).toBeVisible();
  await expect(position).toHaveText("1 из 3");
  const close = (await panel.locator(".guide-close").boundingBox())!;
  expect(close.y).toBe(slot.y);
  expect(Math.abs(close.x - slot.x)).toBeLessThan(4);
  await panel.locator(".guide-primary").tap();
  await expect(position).toHaveText("2 из 3");
  await expect(panel.locator("p")).toHaveText("Каждая цифра от 1 до 9 нужна один раз. Выберите цифру, затем клетку.");
  const reveal = panel.getByRole("button", { name: "Показать ответ" });
  const explanation = (await panel.locator("p").boundingBox())!;
  const revealBox = (await reveal.boundingBox())!;
  expect(explanation.y + explanation.height).toBeLessThanOrEqual(revealBox.y);
  await reveal.tap();
  await expect(position).toHaveText("3 из 3");
  const apply = panel.getByRole("button", { name: "Применить подсказку" });
  await expect(apply).toHaveText("Вписать 3");
  const applyBox = (await apply.boundingBox())!;
  expect(applyBox.x + applyBox.width).toBeLessThan(revealBox.x);
  await expect(page.locator(".entered-digit")).toHaveCount(0);
  await apply.tap();
  await expect(page.locator('[data-cell="65"]')).toHaveText("3");
});
