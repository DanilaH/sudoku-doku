import { describe, expect, it, vi } from "vitest";
import { applyGuide, eraseMistake } from "../src/core/applyGuide";
import { puzzles } from "../src/core/bank";
import { initialState, input, newGame, nextPuzzle, travel, validateState, withGame, type Game } from "../src/core/game";
import { guidance } from "../src/core/guidance";
import { followUp, manualEntry, readFrame, resumeFrame } from "../src/core/help";
import { decodeProfile, encodeProfile } from "../src/core/profile";
import { guideEvent } from "../src/guideEvents";
import { event } from "../src/platform";

vi.mock("../src/platform", () => ({ event: vi.fn() }));

function start() {
  return newGame(nextPuzzle(puzzles, initialState(), "EASY")!);
}
function enter(g: Game, cell: number, digit: number) {
  return followUp(g, input({ ...g, selected: cell }, digit));
}

describe("guide progress and saved actions", () => {
  it("can close, reload and resume help on the same board, then reset on a new position", async () => {
    const g = start(), guide = guidance(g)!;
    const prompt = readFrame(g, guide, 0, true);
    const saved = await decodeProfile(await encodeProfile(withGame(initialState(), prompt)));
    const restored = saved.normal!;
    expect(resumeFrame(restored, guidance(restored)!)).toBe(1);
    const explained = readFrame(restored, guide, 1, true);
    const hit = enter(explained, 65, 3);
    expect(hit.eventName).toBe("hint_manual_target");
    expect(hit.game.hints).toBe(0);
    expect(resumeFrame(hit.game, guidance(hit.game)!)).toBe(0);
    const next = enter(hit.game, 80, 4);
    expect(next.eventName).toBe("hint_manual_next");
    expect(enter(next.game, 1, 6).eventName).toBeUndefined();
    expect(next.game.help).toMatchObject({ requests: 2, explanations: 1, answers: 0 });
    expect(next.game.help?.pending).toBeUndefined();
  });

  it("distinguishes disclosure, automatic fill, undo, redo and a later manual move", () => {
    const g = start(), guide = guidance(g)!;
    const question = readFrame(g, guide, 0, true);
    const shown = readFrame(question, guide, guide.frames.length - 1, false);
    expect(shown.entries).toEqual(g.entries);
    expect(shown.hints).toBe(0);
    const applied = followUp(shown, applyGuide(shown, guide, true));
    expect(applied.eventName).toBeUndefined();
    expect(applied.game.hints).toBe(1);
    expect(applied.game.help?.pending?.stage).toBe("applied");
    expect(manualEntry(shown, applied.game)).toBeUndefined();
    const undo = travel(applied.game), redo = travel(undo, true);
    expect(undo.entries).toEqual(g.entries);
    expect(manualEntry(undo, redo)).toBeUndefined();
    expect(followUp(undo, redo).eventName).toBeUndefined();
    expect(enter(redo, 80, 4).eventName).toBe("hint_manual_next");
    expect(applyGuide(redo, guide, true)).toBe(redo);
    const changed = enter(shown, 1, 3).game;
    expect(applyGuide(changed, guide, true)).toBe(changed);
  });

  it("does not report notes, wrong digits, or error correction as a solved move", () => {
    const g = start(), prompt = readFrame(g, guidance(g)!, 0, true);
    const note = enter({ ...prompt, noteMode: true }, 1, 6);
    expect(note.eventName).toBeUndefined();
    const wrong = enter(prompt, 65, 5);
    expect(wrong.eventName).toBeUndefined();
    const correction = guidance(wrong.game)!;
    const disclosed = readFrame(wrong.game, correction, 2, true);
    const erased = followUp(disclosed, applyGuide(disclosed, correction, false));
    expect(erased.eventName).toBeUndefined();
    expect(erased.game.entries[65]).toBe(0);
    expect(erased.game.hints).toBe(0);
    expect(erased.game.help?.answers).toBe(0);
    expect(travel(erased.game).entries[65]).toBe(5);
  });

  it("preserves pencil mode and the pending observation until a real entry", () => {
    const g = { ...start(), noteMode: true }, guide = guidance(g)!;
    const prompt = readFrame(g, guide, 0, true);
    const noted = enter(prompt, guide.cell, guide.digit).game;
    expect(noted.help?.pending).toEqual(prompt.help?.pending);
    const shown = readFrame(noted, guide, guide.frames.length - 1, false);
    expect(shown.noteMode).toBe(true);
    expect(shown.notes[guide.cell]).toBe(1 << guide.digit);
    const placed = enter({ ...shown, noteMode: false }, guide.cell, guide.digit);
    expect(placed.game.entries[guide.cell]).toBe(guide.digit);
    expect(placed.eventName).toBe("hint_manual_target");
    const wrong = enter({ ...prompt, noteMode: false }, guide.cell, 1).game;
    expect(readFrame({ ...wrong, noteMode: true }, guidance(wrong)!, 0, true).noteMode).toBe(true);
  });

  it("restores notes lost to the last mistake, preserving undo and later edits", () => {
    const g = start();
    const cell = 65, peer = 66;
    let noted = input({ ...g, selected: peer, noteMode: true }, 9);
    noted = input({ ...noted, selected: cell }, 3);
    const wrong = input({ ...noted, noteMode: false }, 9, true);
    expect(wrong.notes[peer]).toBe(0);
    expect(wrong.notes[cell]).toBe(0);
    const corrected = applyGuide(wrong, guidance(wrong)!, true);
    expect(corrected.entries).toEqual(noted.entries);
    expect(corrected.notes).toEqual(noted.notes);
    expect(eraseMistake(wrong)).toEqual(corrected);
    const undone = travel(corrected);
    expect(undone.notes).toEqual(wrong.notes);
    expect(undone.entries).toEqual(wrong.entries);
    expect(travel(undone, true).notes).toEqual(noted.notes);
    expect(() => validateState(withGame(initialState(), corrected))).not.toThrow();

    const later = input({ ...wrong, noteMode: true, selected: peer }, 4);
    const cleared = eraseMistake({ ...later, selected: cell });
    expect(cleared.entries[cell]).toBe(0);
    expect(cleared.notes).toEqual(later.notes);
    const correct = input({ ...g, selected: cell }, 3);
    expect(eraseMistake(correct)).toBe(correct);
    expect(eraseMistake(g)).toBe(g);
  });

  it("sends only the allowlisted guide fields and validates imported history", () => {
    const g = start(), prompt = readFrame(g, guidance(g)!, 0, true);
    guideEvent("hint_requested", prompt);
    expect(event).toHaveBeenCalledWith("hint_requested", expect.objectContaining({
      practice_stage: 1, hint_requests: 1, technique: "gap", help_stage: "prompt",
      step: 1, game_id: g.id, initial_blanks: 38, mode: "normal",
    }));
    const data = vi.mocked(event).mock.calls[0][1]!;
    for (const key of ["cell", "digit", "entries", "givens", "solution", "notes", "text"])
      expect(data).not.toHaveProperty(key);
    const corrupt = withGame(initialState(), prompt);
    corrupt.current!.help!.pending!.technique = "private" as never;
    expect(() => validateState(corrupt)).toThrow();
  });
});
