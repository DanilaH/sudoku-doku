// A new player who follows every guide. The route is not a model of player behaviour.
import assert from "node:assert/strict";
import { applyGuide } from "../src/core/applyGuide";
import { peers, solutions, units } from "../src/core/engine";
import { board, initialState, input, newGame, nextPuzzle, withGame,
  type Game, type PuzzleRef } from "../src/core/game";
import { guidance, type Guide } from "../src/core/guidance";
import { readFrame } from "../src/core/help";

function checkProof(g: Game, guide: Guide, where: string) {
  const { frames, technique, cell, digit } = guide;
  const b = board(g);
  assert.equal(b[cell], 0, where);
  assert.equal(digit, g.solution[cell], where);
  assert.ok(["gap", "choice", "single", "hidden"].includes(technique), where);
  assert.ok(frames.length >= 3, where);
  assert.equal(frames[0].stage, "prompt", where);
  assert.equal(frames[0].blocked.length, 0, where);
  const area = frames[0].area;
  assert.ok(area.includes(cell) && units.some(u => u.join() === area.join()), where);
  const answer = frames[frames.length - 1];
  assert.equal(answer.stage, "answer", where);
  assert.deepEqual(answer.focus, [cell], where);
  assert.ok(answer.text.includes(String(digit)), where);

  // Reconstruct the proof from the visible unit and marked exclusions alone.
  const excluded = new Set<string>();
  for (const [i, f] of frames.entries()) {
    assert.ok(f.text.trim() && f.text.length <= 70 && !f.text.includes("undefined"), where);
    if (i === 0 || i === frames.length - 1) continue;
    assert.equal(f.stage, "reason", where);
    assert.deepEqual(f.area, area, where);
    const now = new Set<string>();
    for (const r of f.blocked) {
      assert.ok(b[r.cell] === 0 && g.solution[r.cell] !== r.digit, where);
      const key = r.cell + "/" + r.digit;
      if (!excluded.has(key)) {
        assert.ok(f.focus.some(c => peers[r.cell].includes(c) && b[c] === r.digit), where);
        excluded.add(key);
      }
      now.add(key);
    }
    assert.deepEqual(now, excluded, where);
  }
  if (technique === "hidden") {
    const spots = area.filter(c => !b[c] && !excluded.has(c + "/" + digit));
    assert.deepEqual(spots, [cell], where);
  } else {
    const missing = [1,2,3,4,5,6,7,8,9].filter(d => !area.some(c => b[c] === d));
    assert.deepEqual(missing.filter(d => !excluded.has(cell + "/" + d)), [digit], where);
  }
}

type Move = Pick<Guide, "technique" | "cell" | "digit"> & { frames: number };

export function practiceRoutes(bank: readonly PuzzleRef[]) {
  const easy = bank.filter(p => p.difficulty === "EASY");
  let state = initialState();
  const routes = [];
  for (let stage = 1; stage <= 7; stage++) {
    const puzzle = nextPuzzle(bank, state, "EASY");
    assert.ok(puzzle && puzzle.practiceStage === stage, "Missing practice stage " + stage);
    const number = easy.findIndex(p => p.puzzle_id === puzzle.puzzle_id) + 1;
    let game = newGame(puzzle, false, "practice-route-" + stage);
    assert.deepEqual(solutions(game.givens), [game.solution], "#" + number);
    const moves: Move[] = [];
    const first: Partial<Record<Guide["technique"], number>> = {};
    const blanks = game.givens.filter(d => !d).length;
    for (let turn = 1; turn <= blanks; turn++) {
      const where = "#" + number + " move " + turn;
      const guide = guidance(game);
      assert.ok(guide, "No guide at " + where);
      checkProof(game, guide, where);
      const { technique, cell, digit, frames } = guide;
      first[technique] ??= turn;
      moves.push({ technique, cell, digit, frames: frames.length });
      const shown = frames.reduce((g, _, i) => readFrame(g, guide, i, i === 0), game);
      assert.deepEqual(board(shown), board(game), where);
      const manual = input(shown, digit, true);
      const applied = applyGuide(shown, guide, true);
      assert.equal(manual.entries[cell], digit, where);
      assert.equal(manual.hints, 0, where);
      assert.equal(applied.hints, 1, where);
      assert.deepEqual(board(manual), board(applied), where);
      game = manual;
    }
    assert.ok(game.completed && guidance(game) === null, "#" + number);
    assert.deepEqual(board(game), game.solution, "#" + number);
    state = withGame(state, game, stage);
    routes.push({ stage, number, first, moves,
      maxFrames: Math.max(...moves.map(m => m.frames)),
      long: moves.filter(m => m.frames > 4).length });
  }
  return routes;
}
