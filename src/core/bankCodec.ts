import type { PuzzleRef } from "./game.ts";
const levels = ["EASY","MEDIUM","HARD"] as const;

// A single ASCII line per puzzle. Fixed-size grids avoid allocating 5,400
// daily puzzle objects or importing generator metadata at startup.
export function packPuzzle(p: PuzzleRef & {technique_version?:number}) {
  const level = levels.indexOf(p.difficulty);
  if (level < 0 || !/^[0-9]{81}$/.test(p.givens) || !/^[1-9]{81}$/.test(p.solution) ||
      !p.puzzle_id || /[\n\r]/.test(p.puzzle_id) ||
      (p.technique_version != null && p.technique_version !== 1)) {
    throw Error("Invalid puzzle in bank");
  }
  return level + p.givens + p.solution + p.puzzle_id;
}

export function unpackPuzzle(row: string): PuzzleRef {
  // Raw catalogues are also used by the unbundled audit tools.
  if (row.startsWith("{")) return JSON.parse(row);
  return {difficulty:levels[Number(row[0])], givens:row.slice(1,82),
    solution:row.slice(82,163), puzzle_id:row.slice(163)};
}
