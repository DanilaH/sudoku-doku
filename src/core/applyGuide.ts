import { bit, peers } from "./engine";
import { lastItem } from "./compat";
import { commit, travel, type Game } from "./game";
import { guidance, type Guide } from "./guidance";

export function eraseMistake(g: Game): Game {
  const cell = g.selected;
  if (g.completed || cell === null || g.givens[cell] ||
      !g.entries[cell] || g.entries[cell] === g.solution[cell]) return g;
  // Undo only the note cleanup caused by this exact input. An older mistake
  // may be followed by deliberate edits, which must survive correction.
  const last = lastItem(g.undo);
  const restore = last?.kind === "input" &&
    last.changes.some(c => c.cell === cell && c.before !== c.after);
  const entries = g.entries.slice();
  entries[cell] = 0;
  return commit(g, entries, restore ? travel(g).notes : g.notes, "erase");
}

/** Recompute at the moment of application. Never trust a stale frame or its removals. */
export function applyGuide(g: Game, displayed: Guide, autoNotes: boolean): Game {
  if (g.completed) return g;
  const current = guidance(g);
  if (!current || current.cell !== displayed.cell || current.digit !== displayed.digit ||
      current.technique !== displayed.technique) return g;
  const { cell, digit } = current;
  if (g.givens[cell]) return g;
  const selected = { ...g, selected: cell };
  let next: Game;
  if (current.technique === "error") {
    next = eraseMistake(selected);
  } else {
    if (g.entries[cell] || digit !== g.solution[cell]) return g;
    const entries = g.entries.slice(), notes = g.notes.slice();
    entries[cell] = digit;
    notes[cell] = 0;
    for (const r of current.removals ?? []) notes[r.cell] &= ~bit(r.digit);
    if (autoNotes) for (const peer of peers[cell]) notes[peer] &= ~bit(digit);
    next = { ...commit(selected, entries, notes, "hint"), hints: g.hints + 1 };
  }
  if (g.help?.pending) {
    next.help = { ...g.help, pending: { ...g.help.pending, frame: -1, stage: digit ? "applied" : "erased" } };
  }
  return next;
}
