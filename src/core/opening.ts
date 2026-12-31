import { units } from "./engine";
import type { Game, State } from "./game";

// The menu illustration and the first real board share this pattern.
// A catalogue change should disable the cue rather than point at a wrong cell.
export const openingPattern = [7, 4, 2, 5, 1, 0, 6, 9, 8] as const;
export const openingBox = units[18 + 6];
export const openingCell = openingBox[openingPattern.indexOf(0)];
const otherBox = units[18 + 8];

export function offerOpening(state: State, game: Game) {
  return !state.normal && !state.results.some(result => !result.dailyDate)
    && game.practiceStage === 1 && !game.dailyDate && !game.replay
    && openingBox.every((cell, index) => game.givens[cell] === openingPattern[index]);
}

// Observe the second box only. It is never highlighted by the opening cue.
export function fillsOtherBox(game: Game, cell: number) {
  return otherBox.includes(cell) && !game.givens[cell]
    && otherBox.every(c => c === cell || game.givens[c] !== 0);
}
