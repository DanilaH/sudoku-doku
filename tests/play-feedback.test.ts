import { expect, it } from "vitest";
import { completion, conflictText, instruction } from "../src/components/playFeedback";
import { board, initialState, input, newGame, validateState } from "../src/core/game";
import { guidance } from "../src/core/guidance";
import { readFrame } from "../src/core/help";
import { firstEasy } from "./browser/first-easy";

it("tells a selected cell from a filled cell, a pencil mark and a duplicate", () => {
  const game = { ...newGame({ ...firstEasy, puzzle_id: "easy", difficulty: "EASY" }), selected: 65 };
  expect(instruction(game)).toContain("Введите цифру");
  expect(instruction({ ...game, noteMode: true })).toContain("заметки");
  const wrong = input(game, 1);
  expect(completion(game, wrong)).toBeNull();
  expect(conflictText(board(wrong), 65)).toBe("Цифра 1 повторяется в строке");
  const right = input(game, 3);
  expect(instruction(right)).toContain("следующую клетку");
  const box = completion(game, right)!;
  expect(box.message).toBe("Квадрат заполнен");
  expect(box.delays.size).toBe(9);
  expect(box.delays.get(65)).toBe(0);
  expect(box.delays.get(54)).toBeGreaterThan(0);
});

it("sweeps all 81 cells once on victory, starting from the last move", () => {
  const game = { ...newGame({ ...firstEasy, puzzle_id: "easy", difficulty: "EASY" }), selected: 65 };
  game.entries = game.solution.map((d, i) => game.givens[i] || i === 65 ? 0 : d);
  const done = completion(game, input(game, 3))!;
  expect(done.delays.size).toBe(81);
  expect(done.delays.get(65)).toBe(0);
  expect(Math.max(...done.delays.values())).toBeLessThanOrEqual(160);
});

it("keeps the player's selection across the explanation but unarms an old move on request", () => {
  const game = { ...newGame({ ...firstEasy, puzzle_id: "easy", difficulty: "EASY" }), selected: 1 };
  const guide = guidance(game)!;
  const prompt = readFrame(game, guide, 0, true);
  expect(prompt.selected).toBeNull();
  expect(readFrame({ ...prompt, selected: 65 }, guide, 1, false).selected).toBe(65);
});

it("starts with uncluttered keys but preserves counters on upgrades and respects explicit settings", () => {
  const state = initialState();
  expect(state.settings.showRemaining).toBe(false);
  expect(validateState(state).settings.showRemaining).toBe(false);
  const old = { ...state, settings: { ...state.settings, showRemaining: undefined, conflicts: false } };
  expect(validateState(old).settings).toMatchObject({ showRemaining: true, conflicts: false });
});
