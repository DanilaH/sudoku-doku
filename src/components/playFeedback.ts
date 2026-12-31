import { units } from "../core/engine";
import { board, digitComplete, type Game } from "../core/game";

export interface Completion {
  message: string;
  closesGroup: boolean;
  accent: boolean;
  delays: Map<number, number>;
}

// A single sweep from the move, even where two completed groups intersect.
export function completion(before: Game, after: Game): Completion | null {
  const prev = board(before), next = board(after);
  const cell = next.findIndex((d, i) => d && d !== prev[i]);
  if (cell < 0 || next[cell] !== after.solution[cell]) return null;
  const groups = units.filter(u => u.includes(cell) && u.every(c => next[c] === after.solution[c]));
  const digit = next[cell];
  const all = digitComplete(after, digit) && !digitComplete(before, digit);
  if (!groups.length && !all) return null;
  const delays = new Map<number, number>();
  const sweep = after.completed ? next.map((_, i) => i) : groups.flat();
  for (const i of sweep) {
    const distance = Math.abs(i % 9 - cell % 9) + Math.abs(Math.floor(i / 9) - Math.floor(cell / 9));
    delays.set(i, distance * (after.completed ? 10 : 16));
  }
  const names = ["", "единицы", "двойки", "тройки", "четвёрки", "пятёрки", "шестёрки", "семёрки", "восьмёрки", "девятки"];
  const message = all ? `Все ${names[digit]} на месте`
    : groups.length === 3 ? "Заполнены строка, столбец и квадрат"
    : groups.length > 1 ? "Сразу две области заполнены!"
    : units.indexOf(groups[0]) < 9 ? "Строка заполнена"
    : units.indexOf(groups[0]) < 18 ? "Столбец заполнен" : "Квадрат заполнен";
  return {
    message, delays,
    closesGroup: groups.length > 0,
    accent: !after.completed && (groups.length > 1 || (groups.length === 1 && !before.firstGroupDone)),
  };
}

export function conflictText(values: number[], cell: number) {
  const d = values[cell];
  const index = units.findIndex(u => u.includes(cell) && u.some(i => i !== cell && values[i] === d));
  const place = index < 9 ? "в строке" : index < 18 ? "в столбце" : "в квадрате";
  return `Цифра ${d} повторяется ${place}`;
}

export function instruction(game: Game) {
  const c = game.selected;
  if (game.inputMode === "digit") {
    if (game.activeDigit) return game.noteMode
      ? `Заметка «${game.activeDigit}» · Выбирайте пустые клетки`
      : `Выбрана цифра ${game.activeDigit} · Нажимайте клетки`;
    return game.noteMode ? "Выберите цифру для заметок" : "Выберите цифру, затем клетки";
  }
  if (c !== null && game.givens[c]) return "Эта цифра дана в условии. Выберите другую клетку";
  if (game.noteMode) return c === null || game.entries[c]
    ? "Выберите пустую клетку для заметок" : "Выберите цифру для заметки";
  if (c === null) return "Выберите пустую клетку, затем цифру";
  return game.entries[c] ? "Выберите следующую клетку" : "Введите цифру в выбранную клетку";
}
