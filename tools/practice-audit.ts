// node --import tsx tools/practice-audit.ts
// Audit the actual opening queue. Only the solve order is simulated, not player decisions.
import { readFileSync } from "node:fs";
import { bit, digits, LogicalSession, parse, units } from "../src/core/engine";
import { initialState, newGame, nextPuzzle, withGame, type PuzzleRef } from "../src/core/game";
import { practiceStage } from "../src/core/curriculum";

const easy: PuzzleRef[] = ["puzzles-v1", "puzzles-v2-extra"].flatMap(name =>
  readFileSync(`bank/${name}.jsonl`, "utf8").trim().split("\n").map(line => JSON.parse(line))
).filter(p => p.difficulty === "EASY");

function assess(p: PuzzleRef) {
  const solver = new LogicalSession(parse(p.givens));
  let firstHidden: number | null = null;
  let hidden = 0, start = 0, sole = 0, soleNaked = 0, gap = 0, choice = 0, moves = 0;
  for (let step = solver.next("EASY"); step; step = solver.next("EASY")) {
    const board = solver.snapshot(), masks = solver.candidates();
    const singles = new Set(masks.flatMap((mask, c) => digits(mask).length === 1 ? [c] : []));
    const possible = new Set(singles);
    const empty = units.map(unit => unit.filter(c => !board[c]));
    for (const cells of empty) {
      for (let d = 1; d <= 9; d++) {
        const spots = cells.filter(c => masks[c] & bit(d));
        if (spots.length === 1) possible.add(spots[0]);
      }
    }
    if (moves === 0) start = possible.size;
    if (board.filter(d => !d).length > 1) {
      if (possible.size === 1) sole++;
      if (singles.size === 1) soleNaked++;
    }
    if (empty.some(cells => cells.length === 1)) gap++;
    else if (empty.some(cells => cells.length === 2 && cells.some(c => singles.has(c)))) choice++;
    if (step.technique === "HIDDEN_SINGLE") {
      firstHidden ??= moves;
      hidden++;
    }
    solver.apply(step, "EASY");
    moves++;
  }
  if (solver.snapshot().join("") !== p.solution) throw Error(`Unsolved: ${p.puzzle_id}`);
  return { number: easy.findIndex(item => item.puzzle_id === p.puzzle_id) + 1,
    moves, start, sole, soleNaked, gap, choice, firstHidden, hidden };
}

let state = initialState();
const rows = [];
for (let i = 0; i < easy.length; i++) {
  const puzzle = nextPuzzle(easy, state, "EASY");
  if (!puzzle || !practiceStage(puzzle.puzzle_id)) break;
  rows.push(assess(puzzle));
  const g = newGame(puzzle, false, `audit-${i}`);
  state = withGame(state, { ...g, completed: true, entries: g.solution.map((d, c) => g.givens[c] ? 0 : d) });
}
console.table(rows);
