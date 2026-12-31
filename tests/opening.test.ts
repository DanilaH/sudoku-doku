import { expect, it } from "vitest";
import { puzzles } from "../src/core/bank";
import { initialState, input, newGame, nextPuzzle, travel, validateState, withGame, type Game } from "../src/core/game";
import { guidance } from "../src/core/guidance";
import { readFrame } from "../src/core/help";
import { stage, trackAttempt, trackMove } from "../src/core/milestones";
import { offerOpening, openingBox, openingCell, openingPattern } from "../src/core/opening";

const fresh = () => newGame(nextPuzzle(puzzles, initialState(), "EASY")!);
const enter = (g: Game, cell: number, digit: number) =>
  trackMove(g, input({...g,selected:cell}, digit));

it("offers the menu square only on a new first practice board", () => {
  const s=initialState(), g=fresh();
  expect(openingBox.map(i=>g.givens[i])).toEqual(openingPattern);
  expect(openingCell).toBe(65);
  expect(offerOpening(s,g)).toBe(true);
  expect(offerOpening(withGame(s,g),g)).toBe(false);
  for (const patch of [{practiceStage:2}, {dailyDate:"2026-10-19"}, {replay:true},
    {givens:g.givens.map((v,i)=>i===openingCell ? 3 : v)}]) {
    expect(offerOpening(s,{...g,...patch})).toBe(false);
  }
});

it("reports the two precise unassisted entries once across save, reload and undo", () => {
  const g=trackAttempt(fresh(),"quick",true);
  const first=enter(g,65,3);
  const state=validateState(stage(withGame(initialState(),first),g,first));
  expect(state.outbox?.map(e=>e.name)).toEqual(["attempt_first_move"]);
  expect(state.outbox![0].params.opening).toBe("first");
  const second=enter(state.normal!,80,4);
  const saved=validateState(stage(withGame(state,second),state.normal,second));
  expect(saved.outbox?.map(e=>e.name)).toEqual(["attempt_first_move","opening_pair_solved"]);
  expect(saved.outbox![1].params).toMatchObject({opening:"pair",hint_requests:0,hints:0});
  const undone=trackMove(second,travel(second)), repeated=enter(undone,80,4);
  expect(stage(saved,undone,repeated).outbox).toHaveLength(2);
});

it("never infers transfer from another valid move, a correction, a hint or a restored legacy game", () => {
  const g=trackAttempt(fresh(),"quick",true), first=enter(g,65,3);
  const help=trackMove(first,readFrame(first,guidance(first)!,0,true));
  for (const game of [
    enter(g,80,4), enter(first,77,3), enter(enter(first,80,1),80,4),
    enter(help,80,4), enter(enter(trackAttempt(fresh(),"legacy"),65,3),80,4),
    enter(enter(trackMove(first,travel(first)),65,3),80,4)
  ]) expect(game.attempt?.opening).not.toBe("pair");
});
