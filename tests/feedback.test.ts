import { expect, it } from "vitest";
import { puzzles } from "../src/core/bank";
import { initialState, input, nextPuzzle, newGame, withGame, chooseDigit, digitComplete, travel } from "../src/core/game";
import { completion } from "../src/components/playFeedback";
import { practiceRoutes } from "../tools/guide-audit";

it("plays a special accent for the first or simultaneous groups, independently of the win", () => {
  let state = initialState(), total = 0, waves = 0;
  const counts = practiceRoutes(puzzles).map(({ moves }, i) => {
    const puzzle = nextPuzzle(puzzles, state, "EASY")!;
    let game = newGame(puzzle, false, "feedback-" + i);
    let accents = 0;
    for (const {cell, digit} of moves) {
      const next = input({...game, selected:cell}, digit, true);
      const cue = completion(game, next);
      if (cue && !next.completed) waves++;
      if (cue?.accent) accents++;
      if (cue?.closesGroup) next.firstGroupDone = true;
      game = next;
      total++;
    }
    expect(game.completed).toBe(true);
    state = withGame(state, game, i + 1);
    return accents;
  });
  expect({total, waves}).toEqual({total:339, waves:138});
  expect(counts).toEqual([5,5,6,5,5,5,5]);
});

it("blocks a tenth digit but allows correcting a placed one and undoing the edit", () => {
  let game = newGame(nextPuzzle(puzzles,initialState(),"EASY")!);
  const nine = game.solution.findIndex((d,c) => !game.givens[c] && d === 9);
  const other = game.solution.findIndex((d,c) => !game.givens[c] && d !== 9);
  game.solution.forEach((d,c) => {
    if (!game.givens[c] && d === 9) game = input({...game, selected:c}, d);
  });
  expect(digitComplete(game,9)).toBe(true);
  expect(chooseDigit({...game,selected:other},9,false).entries[other]).toBe(0);
  expect(chooseDigit({...game,inputMode:"digit"},9,false).activeDigit).toBeNull();
  expect(input({...game,selected:other,noteMode:true},9).notes[other]).toBeTruthy();
  const cleared = chooseDigit({...game,selected:nine},9,false);
  expect(cleared.entries[nine]).toBe(0);
  expect(digitComplete(travel(cleared),9)).toBe(true);
});
