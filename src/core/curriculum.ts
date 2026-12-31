import type { PuzzleRef, Result } from './game';
import { LogicalSession, parse } from './engine';

// IDs are stable across catalogue expansions. The annotated numbers are one-based
// positions in the EASY bank, never the positions in the combined catalogue.
const practice = [
  { id: 'normal2-459fa370530d16621610', moves: 19 }, // 311 · finish a box
  { id: 'sdk-5916ec4bb8b7486dca61', moves: 15 },     // 172 · finish a row
  { id: 'normal2-93fa867522584aa21a8c', moves: 12 }, // 556 · choose between two digits
  { id: 'sdk-2638352f2c179e996aba', moves: 10 },     // 257 · repeat with fewer givens
  { id: 'sdk-f1c47a34d4c01ab7cddb', moves: 5 },      // 241 · longer practice
  { id: 'normal2-bc13e3cd19fdb6bef6bf', moves: 0 },  // 521 · first hidden single
  { id: 'normal2-35979815c7b3f49843df', moves: 0 },  // 344 · repeat on a new board
];

export function practiceStage(puzzleId: string): number | undefined {
  const index = practice.findIndex(item => item.id === puzzleId);
  return index < 0 ? undefined : index + 1;
}

// Advance the original puzzle, never a player's saved board. The bank ID and
// solution stay fixed for unique progress, repeat games and existing saves.
export function prepared(p: PuzzleRef): PuzzleRef {
  const stage = practiceStage(p.puzzle_id);
  if (!stage) return p;
  const moves = practice[stage - 1].moves;
  if (!moves) return { ...p, practiceStage: stage };
  const session = new LogicalSession(parse(p.givens));
  for (let i = 0; i < moves; i++) {
    const step = session.next('EASY');
    if (!step?.placement) return p; // Fall back to the original if a future solver diverges.
    session.apply(step, 'EASY');
  }
  return {
    practiceStage: stage, puzzle_id: p.puzzle_id, solution: p.solution,
    difficulty: p.difficulty, givens: session.snapshot().join(''),
  };
}

// After a win, offer the next stage before returning to declined ones. On
// replacement the caller advances through the entire queue from the active
// puzzle, so even seven consecutive declines lead to a different board.
export function practiceOrder(bank: readonly PuzzleRef[], lastWin?: string) {
  const stages = new Map<number, PuzzleRef>();
  const rest: PuzzleRef[] = [];
  for (const p of bank) {
    const stage = practiceStage(p.puzzle_id);
    if (stage) stages.set(stage, p);
    else rest.push(p);
  }
  const start = lastWin ? practiceStage(lastWin) ?? 0 : 0;
  const ordered: PuzzleRef[] = [];
  for (let i = 0; i < practice.length; i++) {
    const puzzle = stages.get((start + i) % practice.length + 1);
    if (puzzle) ordered.push(puzzle);
  }
  return ordered.concat(rest);
}

export const practiceSize = practice.length;

// Replacing a board advances the queue without completing a lesson.
export function practiceSolved(results: readonly Result[]) {
  const solved = new Set(results.filter(r =>
    r.difficulty === "EASY" && !r.dailyDate && !r.replay
  ).map(r => r.puzzleId));
  return practice.filter(p => solved.has(p.id)).length;
}

export function practiceGoal(stage?: number) {
  switch (stage) {
    case 1: return "Дальше ищем пропуск в квадрате";
    case 2: return "Дальше ищем пропуск в строке";
    case 3: return "Дальше выбираем из двух цифр";
    case 4: return "Дальше сравним строку и столбец";
    case 5: return "Дальше будет меньше готовых цифр";
    case 6: return "Дальше ищем место для цифры";
    case 7: return "Дальше закрепим все приёмы";
    default: return "Можно решать обычные задачи";
  }
}
