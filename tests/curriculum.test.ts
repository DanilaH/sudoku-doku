import { describe, expect, it } from 'vitest';
import { puzzles } from '../src/core/bank';
import { practiceSolved, practiceStage } from '../src/core/curriculum';
import { guidance } from '../src/core/guidance';
import { dailyPuzzle, openDaily } from '../src/core/daily';
import { parse, solutions, solveLogic, units } from '../src/core/engine';
import {
  initialState, input, newGame, nextPuzzle, repeatPuzzle, travel, validateState, withGame,
  type Game, type State,
} from '../src/core/game';
import { decodeProfile, encodeProfile, mergeProfiles } from '../src/core/profile';
import { bankProgress } from '../src/core/progress';

const easy = puzzles.filter(p => p.difficulty === 'EASY');
const order = [311, 172, 556, 257, 241, 521, 344];
const blanks = [38, 42, 44, 47, 52, 59, 57];
const upcoming = (s: State) => nextPuzzle(puzzles, s, 'EASY')!;
const finish = (g: Game): Game => ({
  ...g, completed: true, entries: g.solution.map((d, c) => g.givens[c] ? 0 : d),
});
const won = (s: State) => withGame(s, finish(newGame(upcoming(s))));

describe('ordinary easy practice', () => {
  it('uses a unique solution for every stage and retains the original catalogue', () => {
    let s = initialState();
    for (const [i, number] of order.entries()) {
      const p = upcoming(s), original = easy[number - 1];
      expect(p.puzzle_id).toBe(original.puzzle_id);
      expect(practiceStage(p.puzzle_id)).toBe(i + 1);
      const g = newGame(p);
      expect(g.practiceStage).toBe(i + 1);
      if (i < 5) expect(guidance(g)?.technique).toBe(i < 2 ? 'gap' : 'choice');
      expect(p.solution).toBe(original.solution);
      expect(p.givens.split('0').length - 1).toBe(blanks[i]);
      expect([...original.givens].every((d, c) => d === '0' || d === p.givens[c])).toBe(true);
      expect(original.givens === p.givens).toBe(i >= 5);
      const grid = parse(p.givens);
      expect(solutions(grid)).toEqual([parse(original.solution)]);
      const path = solveLogic(grid, 'EASY');
      expect(path.solved).toBe(true);
      expect(path.steps.filter(st => st.technique === 'HIDDEN_SINGLE')).toHaveLength([0,0,0,0,0,1,2][i]);
      expect(path.steps.findIndex(st => st.technique === 'HIDDEN_SINGLE')).toBe([ -1,-1,-1,-1,-1,15,20 ][i]);
      s = won(s);
    }
    expect(bankProgress(puzzles, s.results, 'EASY')).toEqual({solved: 7, total: 600});
    expect(upcoming(s)).toMatchObject(easy[0]);
  });

  it('keeps a single 600-puzzle bank and rejects inconsistent practice metadata', () => {
    const s = initialState();
    const ids = new Set<string>();
    for (let i = 0; i < easy.length; i++) {
      const p = upcoming(s);
      ids.add(p.puzzle_id);
      s.results.push({
        gameId: String(i), puzzleId: p.puzzle_id, difficulty: 'EASY',
        activeMs: 1, hints: 0, completedAt: i, replay: false,
      });
    }
    expect(ids.size).toBe(600);
    expect(upcoming(s)).toBeNull();
    const g = newGame(upcoming(initialState()));
    for (const change of [{ practiceStage: 3 }, { replay: true }, { dailyDate: '2026-11-30' }]) {
      expect(() => validateState(withGame(initialState(), { ...g, ...change }))).toThrow('Corrupt game');
    }
  });

  it('teaches the two lower boxes, then the fourth row and a choice between 3 and 6', () => {
    const missing = (g: Game, unit: number) => units[unit].filter(c => !g.givens[c]);
    const s = initialState(), box = newGame(upcoming(s));
    expect(missing(box, 24)).toEqual([65]);
    expect(missing(box, 26)).toEqual([80]);
    expect([box.solution[65], box.solution[80]]).toEqual([3, 4]);
    const row = newGame(upcoming(won(s)));
    expect(missing(row, 3)).toEqual([31]);
    expect(row.solution[31]).toBe(1);
    const pair = newGame(upcoming(won(won(s))));
    expect(missing(pair, 5)).toEqual([51, 52]);
    expect([pair.solution[51], pair.solution[52]]).toEqual([3, 6]);
    expect(units[15].some(c => pair.givens[c] === 6)).toBe(true);
  });

  it('moves declined puzzles behind the other practice boards without crediting a win', () => {
    let s = initialState();
    for (const number of order) {
      expect(upcoming(s).puzzle_id).toBe(easy[number - 1].puzzle_id);
      const g = newGame(upcoming(s));
      s = validateState(withGame(s, { ...g, activeMs: 1000 }));
      expect(s.normal?.puzzleId).not.toBe(upcoming(s).puzzle_id);
    }
    expect(s.results).toHaveLength(0);
    expect(s.activeByLevel?.EASY).toBe(7000);
    expect(bankProgress(puzzles, s.results).solved).toBe(0);
    expect(upcoming(s).puzzle_id).toBe(easy[0].puzzle_id);
    expect(upcoming(withGame(s, newGame(upcoming(s))))).toEqual(easy[1]);

    s = withGame(initialState(), newGame(upcoming(initialState())));
    for (const number of order.slice(1)) {
      expect(upcoming(s).puzzle_id).toBe(easy[number - 1].puzzle_id);
      s = won(s);
    }
    expect(upcoming(s).puzzle_id).toBe(easy[310].puzzle_id);
    expect(upcoming(s).givens.split('0')).toHaveLength(39);
  });

  it('leaves previous easy progression and an unfinished original board untouched', () => {
    const old = newGame(easy[310]);
    expect(old.practiceStage).toBeUndefined();
    const live = input({ ...old, selected: old.givens.indexOf(0) }, 1);
    const s = withGame(withGame(initialState(), finish(newGame(easy[0]))), live);
    const saved = validateState(s);
    expect(saved.current?.givens.join('')).toBe(easy[310].givens);
    expect(saved.current?.undo).toEqual(live.undo);
    const result = withGame(saved, finish(live));
    expect(upcoming(result)).toEqual(easy[1]);
    expect(bankProgress(puzzles, result.results).solved).toBe(2);
  });

  it('restores notes, undo, declined position and completed adapted givens after profile sync', async () => {
    let s = initialState();
    s = withGame(s, newGame(upcoming(s)));
    const g = newGame(upcoming(s));
    const noted = input({ ...g, selected: g.givens.indexOf(0), noteMode: true }, 5);
    s = withGame(s, noted);
    const recovered = await decodeProfile(await encodeProfile(s));
    expect(recovered.current).toEqual(s.current);
    expect(travel(recovered.current!).notes).toEqual(g.notes);
    expect(upcoming(recovered).puzzle_id).toBe(easy[555].puzzle_id);
    const completed = withGame(recovered, finish(travel(noted)));
    const remote = await decodeProfile(await encodeProfile(completed));
    const merged = mergeProfiles(s, remote);
    expect(merged.normal?.givens).toEqual(g.givens);
    expect(merged.normal?.practiceStage).toBe(2);
    expect(merged.normal?.completed).toBe(true);
    expect(bankProgress(puzzles, merged.results).solved).toBe(1);
    expect(upcoming(merged).puzzle_id).toBe(easy[555].puzzle_id);
  });

  it('keeps the daily slot intact, with no interference from a legacy date using a shared ID', () => {
    const date = '2025-08-22';
    const original = newGame(dailyPuzzle(date));
    expect(original.puzzleId).toBe(easy[256].puzzle_id);
    const normal = newGame(easy[555]);
    const s = withGame(withGame(initialState(), normal), { ...finish(original), dailyDate: date });
    const daily = openDaily(s, '2026-12-20', '2026-12-20');
    expect(daily.givens.join('')).toBe(dailyPuzzle('2026-12-20').givens);
    const current = withGame(s, daily);
    expect(upcoming(current).puzzle_id).toBe(original.puzzleId);
    expect(current.daily[date].givens).toEqual(original.givens);
    expect(current.normal?.givens).toEqual(normal.givens);
    expect(bankProgress(puzzles, current.results).solved).toBe(0);
  });

  it('does not reorder medium, hard or repeat games and never offers an active board as its replacement', () => {
    for (const level of ['MEDIUM','HARD'] as const) {
      const bank = puzzles.filter(p => p.difficulty === level);
      let s = initialState();
      for (let i = 0; i < 3; i++) {
        const p = nextPuzzle(puzzles, s, level)!;
        expect(p).toEqual(bank[i]);
        s = withGame(s, newGame(p));
      }
      expect(nextPuzzle([bank[2]], s, level)).toBeNull();
      expect(repeatPuzzle([bank[2]], s, level)).toBeNull();
      expect(repeatPuzzle(bank, s, level)).toBe(bank[3]);
    }
    const bank = [easy[310], easy[171]];
    let s = withGame(initialState(), finish(newGame(bank[0])));
    s = withGame(s, newGame(bank[1]));
    expect(nextPuzzle(bank, s, 'EASY')).toBeNull();
    expect(repeatPuzzle(bank, s, 'EASY')).toEqual(bank[0]);
    s = withGame(s, newGame(bank[0], true));
    expect(nextPuzzle(bank, s, 'EASY')?.puzzle_id).toBe(bank[1].puzzle_id);
  });
});

it('counts only distinct ordinary practice wins, not the highest opened stage', () => {
  const first = won(initialState()), second = won(first);
  const skipped = second.results.find(r => r.puzzleId !== first.results[0].puzzleId)!;
  const earlier = first.results[0];
  expect(practiceSolved([skipped, skipped, { ...earlier, dailyDate: '2026-11-04' },
    { ...earlier, replay: true }])).toBe(1);
  let state = second;
  for (let i = 2; i < 8; i++) state = won(state);
  expect(practiceSolved(state.results)).toBe(7);
});
