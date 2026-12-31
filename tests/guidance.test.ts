import { describe, expect, it } from "vitest";
import { puzzles } from "../src/core/bank";
import { allDailyPuzzles } from "../src/core/daily";
import { LogicalSession, peers, units, type Difficulty } from "../src/core/engine";
import { board, initialState, input, newGame, nextPuzzle, validateState, withGame } from "../src/core/game";
import { guidance } from "../src/core/guidance";
import { readFrame, resumeFrame } from "../src/core/help";

function after(n: number, count: number, difficulty: Difficulty = "EASY") {
  const g = newGame(puzzles.filter(p => p.difficulty === difficulty)[n - 1], false, "test");
  const session = new LogicalSession(g.givens);
  for (let i = 0; i < count; i++) session.apply(session.next(difficulty)!, difficulty);
  const givens = session.snapshot();
  return { ...g, givens };
}

function seventhMove() {
  let g = newGame(nextPuzzle(puzzles, initialState(), "EASY")!);
  for (const [cell, digit] of [[65, 3], [80, 4], [66, 9], [76, 7], [77, 3], [41, 9]]) {
    g = input({ ...g, selected: cell }, digit);
  }
  return g;
}

describe("Guide the player on the current board", () => {
  it("leaves the first gap for the player and points to the second box after a manual move", () => {
    const g = after(311, 19);
    const guide = guidance(g)!;
    expect(guide).toMatchObject({ technique: "gap", cell: 65, digit: 3 });
    expect(guide.frames.map(f => f.stage)).toEqual(["prompt", "reason", "answer"]);
    expect(guide.frames[0].area).toEqual(units[24]);
    expect(guide.frames[0].text).toBe("Какой цифры не хватает в нижнем левом квадрате?");
    for (const f of guide.frames.slice(0, 2)) {
      expect(f.text).not.toContain("3");
      expect(f.focus).toEqual([]);
      expect(f.blocked).toEqual([]);
    }
    expect(guide.frames[1].text).toContain("Каждая цифра от 1 до 9 нужна один раз.");
    expect(guide.frames[2].text).toContain("3 справа от 1");
    const played = input({ ...g, selected: 65 }, 3);
    expect(guidance(played)).toMatchObject({ technique: "gap", cell: 80, digit: 4 });
    expect(g.entries.every(d => !d)).toBe(true);
    expect(g.hints).toBe(0);
  });

  it("uses a row for the next gap, then a visible digit in the crossing column", () => {
    const row = guidance(after(172, 15))!;
    expect(row).toMatchObject({ technique: "gap", cell: 31, digit: 1 });
    expect(row.frames[0].area).toEqual(units[3]);
    const choice = guidance(after(556, 12))!;
    expect(choice).toMatchObject({ technique: "choice", cell: 51, digit: 3 });
    expect(choice.frames[0].area).toEqual(units[5]);
    expect(choice.frames[1]).toMatchObject({
      focus: [78], blocked: [{ cell: 51, digit: 6 }],
    });
    expect(choice.frames[1].text).toContain("седьмом столбце");
  });

  it("rules out three places with one clue, then a fourth with a separate clue", () => {
    const guide = guidance(after(521, 15))!;
    expect(guide).toMatchObject({ technique: "hidden", cell: 13, digit: 1 });
    const [prompt, box, column, answer] = guide.frames;
    expect(prompt.area).toEqual(units[1]);
    expect(prompt.focus).toEqual([]);
    expect(box.focus).toEqual([25]);
    expect(box.blocked).toEqual([15, 16, 17].map(cell => ({ cell, digit: 1 })));
    expect(column.focus).toEqual([30]);
    expect(column.blocked).toEqual([...box.blocked, { cell: 12, digit: 1 }]);
    expect(answer.text).toContain("1 слева от 7");
    expect(answer.focus).toEqual([13]);
  });

  it("uses the four visible digits in one column on move seven of the opening game", () => {
    const g = seventhMove(), values = board(g), guide = guidance(g)!;
    expect(guide).toMatchObject({ technique: "single", cell: 26, digit: 8 });
    expect(guide.frames.map(f => f.stage)).toEqual(["prompt", "reason", "reason", "answer"]);
    const [, row, column, answer] = guide.frames;
    expect(row.text).toBe("В третьей строке нужны 4, 6, 7, 8 и 9.");
    expect(column.text).toBe("В девятом столбце есть 4, 6, 7 и 9.");
    expect(column.inlineOptions).toEqual([4, 6, 7, 8, 9]);
    expect(column.blocked).toEqual([4, 6, 7, 9].map(digit => ({ cell: 26, digit })));
    expect(column.focus).toContain(26);
    const witnesses = column.focus.filter(c => c !== 26);
    expect(witnesses.every(c => units[17].includes(c))).toBe(true);
    expect(witnesses.map(c => values[c]).sort()).toEqual([4, 6, 7, 9]);
    expect(answer.text).toContain("Поставьте 8");
  });

  it("resumes a seven-frame save without revealing an answer at an old explanation index", () => {
    const g = seventhMove(), guide = guidance(g)!;
    for (const index of [1, 2, 3, 4, 5, 6]) {
      const revealed = index === 6;
      const saved = readFrame(g, guide, revealed ? 3 : 1, true);
      saved.help!.pending!.frame = index;
      const restored = validateState(withGame(initialState(), saved)).normal!;
      const current = guidance(restored)!;
      const resumed = resumeFrame(restored, current);
      expect(current.frames[resumed].stage).toBe(revealed ? "answer" : "reason");
      if (!revealed) expect(readFrame(restored, current, resumed, true).help!.answers).toBe(0);
    }
  });

  it("shows the largest group first and does not leak later eliminations", () => {
    const guide = guidance(after(1, 0))!;
    expect(guide.technique).toBe("single");
    expect(guide.frames.map(f => f.blocked.length)).toEqual([0, 0, 2, 3, 0]);
    expect(guide.frames[0].focus).toEqual([guide.cell]);
    const [, , first, last] = guide.frames;
    expect(first.inlineOptions).toHaveLength(4);
    expect(last.inlineOptions).toEqual(first.inlineOptions);
    expect(last.blocked.slice(0, 2)).toEqual(first.blocked);
    const remaining = last.inlineOptions!.filter(d => !last.blocked.some(b => b.digit === d));
    expect(remaining).toEqual([guide.digit]);
  });

  it("explains why two possible positions eliminate a third in the same box", () => {
    const guide = guidance(after(1, 16, "MEDIUM"))!;
    expect(guide).toMatchObject({ technique: "locked", cell: 6, digit: 2 });
    expect(guide.frames[0].area).toEqual(units[0]);
    expect(guide.frames[1].candidates).toEqual([6, 7].map(cell => ({ cell, digit: 2 })));
    expect(guide.frames[2]).toMatchObject({
      area: units[20], focus: [6, 7], blocked: [{ cell: 24, digit: 2 }],
    });
    expect(guide.frames[3].area).toEqual(units[15]);
    expect(guide.frames[3].blocked).toEqual([{ cell: 24, digit: 2 }]);
  });

  it.each([
    { n: 1, steps: 17, cells: [0, 8], digits: [3, 6], hidden: false },
    { n: 2, steps: 32, cells: [11, 20], digits: [4, 6], hidden: true },
  ])("shows both cells and the exact exclusions of a pair (hidden=$hidden)", ({ n, steps, cells, digits, hidden }) => {
    const g = after(n, steps, "HARD");
    const guide = guidance(g)!;
    expect(guide.technique).toBe("pair");
    expect(guide.frames[1].focus).toEqual(cells);
    expect(guide.frames[1].candidates).toEqual(cells.flatMap(cell => digits.map(digit => ({ cell, digit }))));
    expect(guide.frames[2].blocked.length).toBeGreaterThan(0);
    for (const r of guide.frames[2].blocked) {
      expect(cells.includes(r.cell)).toBe(hidden);
      expect(digits.includes(r.digit)).toBe(!hidden);
      expect(guide.removals).toContainEqual(r);
      expect(g.solution[r.cell]).not.toBe(r.digit);
    }
  });

  it("explains mistakes first, including a wrong guess with no visible conflict", () => {
    const g = after(311, 19);
    const duplicate = input({ ...g, selected: 65 }, 1);
    const guide = guidance(duplicate)!;
    expect(guide).toMatchObject({ technique: "error", cell: 65, digit: 0 });
    expect(guide.frames[1].focus).toEqual([65, 64]);
    const cell = 1;
    const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(d =>
      d !== g.solution[cell] && peers[cell].every(c => g.givens[c] !== d))!;
    const guess = input({ ...g, selected: cell }, wrong);
    const correction = guidance(guess)!;
    expect(correction).toMatchObject({ technique: "error", cell, digit: 0 });
    expect(correction.frames[1].text).toContain("6 и 8");
    expect(correction.frames[2].text).toContain("оставьте эту клетку пустой");
  });

  it("does not invent a move for a finished or unsupported board", () => {
    const g = after(311, 19);
    expect(guidance({ ...g, givens: g.solution })).toBeNull();
    expect(guidance({ ...g, givens: Array(81).fill(0) })).toBeNull();
  });

  it("can follow every recommendation to completion across regular and daily games", () => {
    for (const p of [...puzzles.slice(0, 6), ...allDailyPuzzles().slice(0, 6)]) {
      let g = newGame(p, false, "test");
      while (!g.completed) {
        const guide = guidance(g)!;
        expect(guide.digit).toBe(g.solution[guide.cell]);
        expect(board(g)[guide.cell]).toBe(0);
        expect(guide.frames[0].stage).toBe("prompt");
        expect(guide.frames[guide.frames.length - 1].stage).toBe("answer");
        for (const f of guide.frames) {
          expect(f.text.length).toBeLessThanOrEqual(70);
          for (const r of f.blocked) expect(g.solution[r.cell]).not.toBe(r.digit);
        }
        g = input({ ...g, selected: guide.cell }, guide.digit);
      }
      expect(board(g)).toEqual(g.solution);
    }
  });
});
