import { expect, test, type Page } from "@playwright/test";
import { firstEasy } from "./first-easy";

test.use({ isMobile: true, hasTouch: true });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const key = (page: Page, digit: string) => button(page, `Ввести ${digit}`);

async function start(page: Page) {
  await page.getByRole("button", { name: "Начать лёгкую партию" }).tap();
}

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test.describe(`Touch play at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test("notes stay visible during help and the keys stay put through each step", async ({ page }) => {
      await page.goto("/");
      await start(page);
      const notes = button(page, "Заметки");
      const guide = page.locator(".guide-panel");
      const target = cell(page, 65);
      await notes.tap();

      const board = page.locator(".board");
      const keypad = page.locator(".numpad");
      const boardBox = await board.boundingBox();
      const keypadBox = await keypad.boundingBox();
      const checkPosition = async () => {
        await expect(keypad).toBeInViewport({ ratio: 0.99 });
        await expect(board).toBeInViewport({ ratio: 0.99 });
        expect(await keypad.boundingBox()).toEqual(keypadBox);
        expect(await board.boundingBox()).toEqual(boardBox);
      };

      await button(page, "Подсказка").tap();
      await expect(guide).toHaveAttribute("data-stage", "prompt");
      await expect(notes).toBeInViewport({ ratio: 0.99 });
      await expect(notes).toHaveAttribute("aria-pressed", "true");
      await checkPosition();

      await target.tap();
      await key(page, "3").tap();
      await expect(target.locator(".notes")).toHaveText("3");
      await expect(guide).toHaveAttribute("data-stage", "prompt");
      await guide.locator(".guide-primary").tap();
      await expect(target).toHaveAttribute("aria-pressed", "true");
      await expect(notes).toHaveAttribute("aria-pressed", "true");
      await checkPosition();
      await notes.tap();
      await expect(notes).toHaveAttribute("aria-pressed", "false");
      await expect(guide).toBeVisible();
      await key(page, "3").tap();
      await expect(target.locator(".entered-digit")).toHaveText("3");
      await expect(guide).toBeHidden();
      await checkPosition();

      await button(page, "Подсказка").tap();
      for (const stage of ["prompt", "reason", "answer"]) {
        if (stage !== "prompt") await guide.locator(".guide-primary").tap();
        await expect(guide).toHaveAttribute("data-stage", stage);
        await expect(guide).toBeInViewport({ ratio: 0.99 });
        await checkPosition();
      }
    });

    test("an incorrect full board can be fixed in place and victory keeps the solved grid", async ({ page }) => {
      test.slow(); // Solve all 38 blanks with real taps.
      await page.goto("/");
      await button(page, "Настройки").tap();
      await page.getByLabel("Показывать таймер").uncheck();
      // Manual checking must still be available when all automatic assistance is off.
      await page.getByLabel("Подсвечивать конфликты").uncheck();
      await button(page, "На главную").tap();
      await start(page);
      const board = page.locator(".board");
      const mistake = cell(page, 65);
      await mistake.tap();
      await key(page, "1").tap();
      const initialBox = await board.boundingBox();
      for (let i = 0; i < 81; i++) {
        if (firstEasy.givens[i] !== "0" || i === 65) continue;
        await cell(page, i).tap();
        await key(page, firstEasy.solution[i]).tap();
      }
      const show = page.locator(".full-warning button");
      await expect(show).toBeInViewport({ ratio: 0.99 });
      await expect(page.getByText(/Выберите пустую клетку/)).toBeHidden();
      await button(page, "Пауза").tap();
      await expect(board).toBeHidden();
      await expect(page.locator(".full-warning button:visible:enabled")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Проверить", disabled: false })).toHaveCount(0);
      await button(page, "Продолжить").tap();
      await show.tap();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(mistake).toHaveAttribute("aria-invalid", "true");
      await expect(mistake).toBeInViewport({ ratio: 0.99 });
      await mistake.tap();
      await key(page, "3").tap();
      await expect(page.getByRole("heading", { name: "Судоку решено" })).toBeVisible();
      await expect(page.locator(".practice-progress")).toContainText("1 из 7");
      await expect(page.locator(".practice-progress")).toContainText("пропуск в строке");
      await expect(page.locator(".practice-steps .done")).toHaveCount(1);
      for (const part of [".win-mark", ".primary", ".text-button"]) {
        await expect(page.locator(".result " + part)).toBeInViewport({ ratio: 0.99 });
      }
      await expect(board).toBeInViewport({ ratio: 0.99 });
      await expect(board.locator(".cell")).toHaveText([...firstEasy.solution]);
      expect(await board.boundingBox()).toEqual(initialBox);
      await expect(page.locator(".game-page")).not.toContainText(/\d+:\d{2}/);
      // Deliberately leave after the guard for a possible double tap on the last key.
      await page.waitForTimeout(420);
      await page.locator(".result .text-button").tap();
      await expect(page.locator(".opening")).toContainText("Лёгкий уровень");
      await button(page, "Следующая задача").tap();
      await expect(page.locator(".game-heading small")).toHaveText("Практика 2/7");
      await expect(page.locator(".game-heading")).toContainText("Лёгкий");
      await expect(page.locator(".board .cell.entry").first()).toBeEnabled();
      expect(await page.locator(".board .cell").allTextContents()).not.toEqual(
        [...firstEasy.givens].map(n => n === "0" ? "" : n)
      );
    });
  });
}

test("digit-first input releases the completed digit before the next tap", async ({ page }) => {
  await page.goto("/");
  await start(page);
  await page.getByLabel("Режим ввода", { exact: true }).tap();
  await button(page, "Цифра → клетки").tap();
  const one = key(page, "1");
  await one.tap();
  await expect(one).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 81; i++) {
    if (firstEasy.givens[i] === "0" && firstEasy.solution[i] === "1") {
      await cell(page, i).tap();
    }
  }
  await expect(one).toHaveAttribute("aria-pressed", "false");
  const blank = cell(page, 65);
  await blank.tap();
  await expect(blank).toHaveText("");
  await expect(page.locator(".board .cell").filter({ hasText: /^1$/ })).toHaveCount(9);
});

test("visible duplicates are flagged by default, other mistakes only on request", async ({ page }) => {
  await page.goto("/");
  await start(page);
  const entry = cell(page, 1);
  await entry.tap();
  await key(page, "2").tap();
  // R1C1 is a given 2. Both ends of the conflict should stand out.
  await expect(cell(page, 0)).toHaveClass(/\bconflict-peer\b/);
  await expect(cell(page, 0)).not.toHaveAttribute("aria-invalid", "true");
  await expect(entry).toHaveClass(/\bbad\b/);
  await entry.tap();
  await key(page, "8").tap();
  // 8 is legal among the givens but the solution has 6.
  await expect(entry).toHaveText("8");
  await expect(page.locator(".board .bad")).toHaveCount(0);
  await button(page, "Проверить").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(entry).toHaveAttribute("aria-invalid", "true");
  await entry.tap();
  await key(page, "6").tap();
  await expect(entry).toHaveText("6");
  await expect(page.locator(".board .bad")).toHaveCount(0);
});
