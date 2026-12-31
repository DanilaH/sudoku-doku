import type { Game } from "./game";
import type { Guide, GuideFrame } from "./guidance";
import { lastItem } from "./compat";

interface FollowUp {
  cell: number;
  technique: Guide["technique"];
  stage: GuideFrame["stage"] | "applied" | "erased";
  frame: number;
  targetEntered: boolean;
}

/** One pending observation per game. Never store a second board or the answer. */
export interface HelpHistory {
  requests: number;
  explanations: number;
  answers: number;
  pending?: FollowUp;
}

export function validHelp(h?: HelpHistory) {
  if (h === undefined) return true;
  if (!h || ![h.requests, h.explanations, h.answers].every(n => Number.isSafeInteger(n) && n >= 0))
    return false;
  const p = h.pending;
  return p === undefined || Boolean(p &&
    Number.isInteger(p.cell) && p.cell >= 0 && p.cell < 81 &&
    Number.isSafeInteger(p.frame) && p.frame >= -1 &&
    typeof p.targetEntered === "boolean" &&
    ["gap","choice","single","hidden","locked","pair","error"].includes(p.technique) &&
    ["prompt","reason","answer","applied","erased"].includes(p.stage));
}

export function resumeFrame(g: Game, guide: Guide) {
  const last = g.help?.pending;
  if (!last || last.frame < 0 || last.cell !== guide.cell ||
      last.technique !== guide.technique) return 0;
  // A shorter proof can put the answer at an old explanation index.
  // Only resume the answer if the player had explicitly revealed it.
  if (last.stage === "answer") return guide.frames.length - 1;
  if (last.stage === "reason") {
    const index = Math.min(last.frame, guide.frames.length - 2);
    return guide.frames[index]?.stage === "reason" ? index : 0;
  }
  // Asking again without a move goes straight to the explanation.
  return last.stage === "prompt" && guide.frames[1]?.stage === "reason" ? 1 : 0;
}

export function readFrame(g: Game, guide: Guide, index: number, requested: boolean): Game {
  const { stage } = guide.frames[index];
  const h = g.help ?? { requests: 0, answers: 0, explanations: 0 };
  const help: HelpHistory = {
    requests: h.requests + Number(requested),
    explanations: h.explanations + Number(stage === "reason"),
    answers: h.answers + Number(stage === "answer" && guide.technique !== "error"),
    pending: { cell: guide.cell, technique: guide.technique, stage, frame: index, targetEntered: false },
  };
  // Select the answer without changing the player's pencil preference.
  // A new region must not leave the previous move armed.
  const target = stage === "answer" || guide.technique === "error";
  return {
    ...g, help, selected: target ? guide.cell : requested ? null : g.selected,
    ...(requested && g.inputMode === "digit" ? { activeDigit: null } : {}),
  };
}

// Never count redo, notes, automated placements or clearing a digit as manual input.
export function manualEntry(prev: Game, next: Game) {
  const move = lastItem(next.undo);
  if (move?.kind !== "input" || next.undo.length <= prev.undo.length ||
      move === lastItem(prev.redo)) return;
  return move.changes.find(c => c.after !== 0 && c.after !== c.before);
}

export function followUp(prev: Game, next: Game) {
  const pending = prev.help?.pending;
  if (!pending || !next.help || prev.entries === next.entries ||
      !prev.entries.some((v, i) => v !== next.entries[i])) return { game: next };
  const entry = manualEntry(prev, next);
  const correct = entry && entry.after === next.solution[entry.cell];
  const other = correct && entry.cell !== pending.cell;
  const hit = correct && !other && !pending.targetEntered;
  const record = next.help.pending;
  const help: HelpHistory = {
    ...next.help,
    pending: other || !record ? undefined : { ...record, frame: -1, targetEntered: record.targetEntered || !!hit },
  };
  return {
    game: { ...next, help },
    eventName: other ? "hint_manual_next" : hit ? "hint_manual_target" : undefined,
  };
}
