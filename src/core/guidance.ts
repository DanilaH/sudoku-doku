import { board, errors, gameHint, type Game } from "./game";
import { peers, units, type Board, type Step } from "./engine";

type Candidate = { cell: number; digit: number };
export interface GuideFrame {
  stage: "prompt" | "reason" | "answer";
  text: string;
  area: number[];
  focus: number[];
  blocked: Candidate[];
  candidates?: Candidate[];
  // Keep all original choices visible while crossings eliminate them.
  inlineOptions?: number[];
}

export interface Guide {
  technique: "gap" | "choice" | "single" | "hidden" | "locked" | "pair" | "error";
  cell: number;
  digit: number;
  frames: GuideFrame[];
  removals?: Candidate[];
}

// Unit indices follow engine.ts: rows, columns, then boxes.
const rows = ["первой", "второй", "третьей", "четвёртой", "пятой", "шестой", "седьмой", "восьмой", "девятой"];
const columns = ["первом", "втором", "третьем", "четвёртом", "пятом", "шестом", "седьмом", "восьмом", "девятом"];
const boxes = [
  "верхнем левом", "верхнем среднем", "верхнем правом",
  "среднем левом", "центральном", "среднем правом",
  "нижнем левом", "нижнем среднем", "нижнем правом",
];
const locations = [
  ...rows.map((s, i) => (i === 1 ? "во " : "в ") + s + " строке"),
  ...columns.map((s, i) => (i === 1 ? "во " : "в ") + s + " столбце"),
  ...boxes.map(s => "в " + s + " квадрате"),
];
const at = (u: number) => locations[u][0].toUpperCase() + locations[u].slice(1);
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const groups = units.map((_, i) => i);
const gapOrder = groups.slice(18).concat(groups.slice(0, 18));
const through = (cell: number) => groups.filter(i => units[i].includes(cell));
const missing = (b: Board, u: number) => all.filter(d => !units[u].some(c => b[c] === d));
function frame(stage: GuideFrame["stage"], text: string, unit: number, focus: number[] = [],
               blocked: Candidate[] = [], candidates?: Candidate[]): GuideFrame {
  return { stage, text, area: units[unit] ?? [], focus, blocked, candidates };
}

function answer(b: Board, unit: number, cell: number, digit: number, lead = "") {
  // A neighbour is an unambiguous landmark only within the same row or box.
  const sameRow = (c: number) => Math.floor(c / 9) === Math.floor(cell / 9);
  const near = (c: number) => sameRow(c) && units[unit].includes(c) && b[c];
  const location = near(cell - 1) ? "справа от " + b[cell - 1]
    : near(cell + 1) ? "слева от " + b[cell + 1] : "в выделенную клетку";
  return frame("answer", `${lead}Поставьте ${digit} ${location}.`, unit, [cell]);
}

function correction(b: Board, cell: number): Guide {
  const d = b[cell];
  const u = through(cell).find(i => units[i].some(c => c !== cell && b[c] === d));
  const other = u === undefined ? undefined : units[u].find(c => c !== cell && b[c] === d);
  // Local legality is not proof that any particular choice is correct.
  // Other incorrect entries may have already ruled out the real digit.
  const possible = all.filter(digit => !peers[cell].some(c => b[c] === digit));
  const reason = possible.length === 1
    ? "Повтора нет. Проверим другие клетки, прежде чем решать эту."
    : "Без повтора сюда подходят " + digitList(possible) + ".";
  return {
    technique: "error", cell, digit: 0,
    frames: [
      frame("prompt", `Проверьте цифру ${d} в выделенной клетке.`, u ?? -1, [cell]),
      u !== undefined && other !== undefined
        ? frame("reason", `${at(u)} цифра ${d} повторяется.`, u, [cell, other])
        : frame("reason", reason, -1, [cell]),
      frame("answer", u === undefined
        ? `Сотрите ${d}. Пока оставьте эту клетку пустой.`
        : `Сотрите ${d} в выделенной клетке. Повторы запрещены.`, u ?? -1, [cell]),
    ],
  };
}

function simple(b: Board): Guide | null {
  const holes = units.map(u => u.filter(c => !b[c]));
  // Prefer another nearly finished box when a move also opens up a row.
  const gap = gapOrder.find(u => holes[u].length === 1);
  if (gap !== undefined) {
    const [cell] = holes[gap], [digit] = missing(b, gap);
    return {
      technique: "gap", cell, digit,
      frames: [
        frame("prompt", `Какой цифры не хватает ${locations[gap]}?`, gap),
        frame("reason", "Каждая цифра от 1 до 9 нужна один раз.", gap),
        answer(b, gap, cell, digit),
      ],
    };
  }
  for (const u of groups) {
    if (holes[u].length !== 2) continue;
    const ds = missing(b, u);
    for (const cell of holes[u]) for (const excluded of ds) {
      const cross = through(cell).find(i => units[i].some(c => b[c] === excluded));
      if (cross === undefined) continue;
      const witness = units[cross].find(c => b[c] === excluded)!;
      const digit = ds.find(d => d !== excluded)!;
      return {
        technique: "choice", cell, digit,
        frames: [
          frame("prompt", `Найдите две пропущенные цифры ${locations[u]}.`, u),
          frame("reason", `Нужны ${ds.join(" и ")}. ${at(cross)} уже есть ${excluded}.`,
            u, [witness], [{ cell, digit: excluded }]),
          answer(b, u, cell, digit),
        ],
      };
    }
  }
  return null;
}

// Omit eliminations that do not contribute to this placement. A hidden pattern
// relies on the absence of its digits elsewhere, a naked one on other digits
// being impossible in its source cells.
function depends(s: Step, r: Candidate) {
  if (s.technique === "NAKED_PAIR" || s.technique === "NAKED_SINGLE")
    return s.sourceCells.includes(r.cell) && !s.digits.includes(r.digit);
  return units[s.unitIndex!].includes(r.cell) && !s.sourceCells.includes(r.cell) && s.digits.includes(r.digit);
}
function chain(steps: Step[]) {
  const proof = [steps[steps.length - 1]];
  for (let i = steps.length - 2; i >= 0; i--) {
    if (steps[i].removals.some(r => proof.some(s => depends(s, r)))) proof.unshift(steps[i]);
  }
  return proof;
}

function explainElimination(s: Step, frames: GuideFrame[]) {
  const u = s.unitIndex!, cells = s.sourceCells, ds = s.digits.join(" и ");
  const marks = cells.flatMap(cell => s.digits.map(digit => ({ cell, digit })));
  if (s.technique === "LOCKED_CANDIDATES") {
    const cross = through(cells[0]).find(i => i !== u && cells.every(c => units[i].includes(c)))!;
    const n = cells.length === 2 ? "два" : "три";
    frames.push(
      frame("reason", `Для ${ds} осталось ${n} места. Все они ${locations[cross]}.`, u, cells, [], marks),
      frame("reason", `${at(cross)} исключите ${ds} из остальных клеток.`,
        cross, cells, s.removals, marks),
    );
  } else {
    const hidden = s.technique === "HIDDEN_PAIR";
    frames.push(
      frame("reason", hidden
        ? `${at(u)} для ${ds} есть лишь две клетки.`
        : `В этих двух клетках возможны только ${ds}.`,
        u, cells, [], marks),
      frame("reason", hidden
        ? `Оставьте в этих клетках только ${ds}.`
        : `${at(u)} исключите ${ds} из остальных клеток.`,
        u, cells, s.removals, marks),
    );
  }
}

// In a hidden single, one visible digit may rule out several places. Start
// with the group that explains the most, retaining earlier crossed-out places.
function hidden(b: Board, u: number, cell: number, digit: number, prior: Candidate[], frames: GuideFrame[]) {
  let blocked = prior.filter(r => units[u].includes(r.cell) && r.digit === digit);
  frames.push(frame(frames.length ? "reason" : "prompt", `Найдите место для ${digit} ${locations[u]}.`, u, [], blocked));
  const rest = new Set(units[u].filter(c => !b[c] && c !== cell && !blocked.some(r => r.cell === c)));
  while (rest.size) {
    const [best] = groups.filter(i => units[i].some(c => b[c] === digit))
      .map(i => ({ i, cells: units[i].filter(c => rest.has(c)) }))
      .sort((a, b) => b.cells.length - a.cells.length);
    if (!best?.cells.length) break;
    const witness = units[best.i].find(c => b[c] === digit)!;
    for (const c of best.cells) rest.delete(c);
    blocked = [...blocked, ...best.cells.map(cell => ({ cell, digit }))];
    const excluded = ["", blocked.length === 1 ? "Одно место отпадает" : "Ещё одно место отпадает", "Два места отпадают", "Три места отпадают"][best.cells.length];
    frames.push(frame("reason", `${at(best.i)} уже есть ${digit}. ${excluded}.`, u, [witness], blocked));
  }
  frames.push(answer(b, u, cell, digit, "Осталось одно место. "));
}

function digitList(values: number[]) {
  return values.length < 2 ? values.join("") : values.slice(0, -1).join(", ") + " и " + values[values.length - 1];
}

function single(b: Board, cell: number, digit: number, prior: Candidate[], frames: GuideFrame[]) {
  const [u, ...crossings] = through(cell).sort((a, c) => missing(b, a).length - missing(b, c).length);
  let blocked = prior.filter(r => r.cell === cell);
  frames.push(frame(frames.length ? "reason" : "prompt", "Какая цифра подойдёт в выделенную клетку?", u, [cell], blocked));
  const ds = missing(b, u);
  const options = frame("reason", `${at(u)} нужны ${digitList(ds)}.`, u, [cell], blocked);
  if (blocked.length) {
    options.text = "Сверьте оставшиеся варианты.";
    options.inlineOptions = ds;
  }
  frames.push(options);

  // Each crossing can rule out several digits at once. Explain the strongest
  // crossing first and never count a shared witness or prior elimination twice.
  const rest = new Set(ds.filter(d => d !== digit && !blocked.some(r => r.digit === d)));
  while (rest.size) {
    const [best] = crossings.map(unit => ({
      unit, witnesses: units[unit].filter(c => rest.has(b[c])),
    })).sort((a, b) => b.witnesses.length - a.witnesses.length);
    if (!best.witnesses.length) break;
    const excluded = best.witnesses.map(c => b[c]).sort((a, b) => a - b);
    for (const d of excluded) rest.delete(d);
    blocked = [...blocked, ...excluded.map(digit => ({ cell, digit }))];
    const text = `${at(best.unit)} есть ${digitList(excluded)}.`;
    const reason = frame("reason", text, u, [...best.witnesses, cell], blocked);
    reason.inlineOptions = ds;
    frames.push(reason);
  }
  frames.push(answer(b, u, cell, digit));
}

export function guidance(g: Game): Guide | null {
  if (g.completed) return null;
  const b = board(g), [wrong] = errors(g);
  if (wrong !== undefined) return correction(b, wrong);
  const easy = simple(b);
  if (easy) return easy;
  const hint = gameHint(g);
  if (hint.kind !== "logical") return null;
  const proof = chain(hint.steps), end = proof[proof.length - 1];
  const [cell, digit] = end.placement!;
  const frames: GuideFrame[] = [];
  const first = proof[0];
  if (first !== end) {
    const u = first.unitIndex!;
    frames.push(frame("prompt", first.technique === "LOCKED_CANDIDATES"
      ? `Найдите все места для ${first.digits[0]} ${locations[u]}.`
      : `Какие две клетки ${locations[u]} займут ${first.digits.join(" и ")}?`, u));
    for (const step of proof.slice(0, -1)) explainElimination(step, frames);
  }
  const removed = proof.flatMap(s => s.removals);
  if (end.technique === "HIDDEN_SINGLE") hidden(b, end.unitIndex!, cell, digit, removed, frames);
  else single(b, cell, digit, removed, frames);
  const technique = first.technique === "NAKED_SINGLE" ? "single"
    : first.technique === "HIDDEN_SINGLE" ? "hidden"
    : first.technique === "LOCKED_CANDIDATES" ? "locked" : "pair";
  return { technique, cell, digit, frames, removals: hint.steps.flatMap(s => s.removals) };
}
