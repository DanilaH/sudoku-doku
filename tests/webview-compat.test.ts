import { afterEach, expect, it, vi } from "vitest";
import { puzzles } from "../src/core/bank";
import { openDaily } from "../src/core/daily";
import { initialState, input, newGame, travel, validateState, withGame } from "../src/core/game";
import { ProfileStorage } from "../src/platform/accounts";
import { SaveQueue } from "../src/platform/storage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses available random bytes for normal games without crypto.randomUUID", () => {
  vi.stubGlobal("crypto", { getRandomValues: (b: Uint8Array) => b.fill(255) });
  expect(newGame(puzzles[0]).id).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
});

it("still separates local games if a WebView blocks crypto", () => {
  vi.stubGlobal("crypto", undefined);
  vi.spyOn(Math, "random").mockReturnValue(0);
  const first = newGame(puzzles[0]);
  const second = newGame(puzzles[0]);
  expect(first.id).not.toBe(second.id);
  expect(Object.keys(withGame(withGame(initialState(), first), second).activity!)).toHaveLength(2);
});

it("saves and restores normal and daily games without structuredClone", async () => {
  vi.stubGlobal("structuredClone", undefined);
  vi.stubGlobal("crypto", { getRandomValues: (b: Uint8Array) => b.fill(1) });
  const g = newGame(puzzles[0]);
  const cell = g.givens.indexOf(0);
  const played = input({ ...g, selected: cell }, g.solution[cell]);
  const normal = withGame(initialState(), played);
  const date = "2026-10-19";
  const daily = openDaily(normal, date, date);
  expect(daily.id).toBe("daily-v2-" + date);
  const state = withGame(normal, daily);
  expect(normal.activity).not.toHaveProperty(daily.id);

  let raw: string | null = null;
  const session = () => new SaveQueue(new ProfileStorage({
    read: async () => raw,
    write: async value => { raw = value; },
  }));
  const save = session().save(state);
  // The pending write must be detached from subsequent changes to the caller.
  state.normal!.entries[cell] = 0;
  await save;
  const loaded = (await session().load())!;
  expect(loaded.current).toEqual(state.current);
  expect(loaded.normal!.entries[cell]).toBe(g.solution[cell]);
  expect(travel(loaded.normal!).entries[cell]).toBe(0);
  expect(() => validateState(state)).toThrow("Broken history chain");
});
