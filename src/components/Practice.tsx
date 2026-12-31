import { useEffect, useEffectEvent, useRef, useState } from "react";
import { practiceGoal, practiceSize, practiceSolved } from "../core/curriculum";
import { errors, type Game, type Result } from "../core/game";
import { guidance, type Guide } from "../core/guidance";
import type { ActiveClock } from "../core/time";
import { gameInfo } from "../core/milestones";
import { event } from "../platform";

export function PracticeProgress({ results, next }: { results: Result[]; next?: number }) {
  const solved = practiceSolved(results);
  return (
    <div className="practice-progress">
      <div>
        <strong>{solved === practiceSize ? "Практика пройдена" : "Практика"} · {solved} из {practiceSize}</strong>
        <span className="practice-steps" aria-hidden="true">
          {Array.from({length:practiceSize}, (_, i) => <i key={i} className={i < solved ? "done" : ""} />)}
        </span>
      </div>
      <p>{practiceGoal(next)}</p>
    </div>
  );
}

type Cue = {
  entries: Game["entries"];
  technique: Guide["technique"];
  text: string;
  area: number[];
  focus: number[];
};

// Only a question. An unrelated mistake is left for an explicit check.
function prompt(game: Game, recovery: boolean): Cue | null {
  if (!recovery && (game.help?.pending?.frame ?? -1) >= 0) return null;
  if (game.completed || game.noteMode || game.activeDigit || errors(game).length) return null;
  const guide = guidance(game);
  if (!guide || guide.technique === "error") return null;
  const { text, area, focus } = guide.frames[0];
  // Let the player find the second square independently.
  if (!recovery && guide.technique === "gap" && game.practiceStage === 1) return null;
  return { entries: game.entries, technique: guide.technique, text, area, focus };
}

export function usePracticeCue(game: Game | null, enabled: boolean, clock: ActiveClock,
  releaseSelection: () => void) {
  const clearSelection = useEffectEvent(releaseSelection);
  const [cue, setCue] = useState<Cue | null>(null);
  const shown = useRef(new Set<string>());
  const pending = useRef<{id:string; technique:Guide["technique"]; answers:number; requests:number} | null>(null);
  useEffect(() => { pending.current = null; setCue(null); }, [game?.id]);
  const current = cue?.entries === game?.entries ? cue : null;
  const available = enabled && game && !game.noteMode && !game.activeDigit;
  useEffect(() => {
    if (!available || current || !game?.practiceStage || game.dailyDate || game.replay ||
        game.inputMode === "digit" || game.notes.some(Boolean) ||
        (game.selected !== null && !game.entries[game.selected] && !game.givens[game.selected]) ||
        game.entries.filter(Boolean).length >= 12) return;
    // Checkpoints only update the clock. They must not keep postponing the cue.
    const timer = setTimeout(() => {
      const next = prompt(game, false);
      if (!next) return;
      const key = game.id + "/" + next.technique;
      if (shown.current.has(key)) return;
      // A prompt about another region must never leave the last entry
      // armed for keyboard input or an accidental tap on the number pad.
      if (game.selected !== null) clearSelection();
      shown.current.add(key);
      setCue(next);
      pending.current = { id:game.id, technique:next.technique,
        answers:game.help?.answers ?? 0, requests:game.help?.requests ?? 0 };
      const now = { ...game, activeMs: clock.value(performance.now()) };
      void event("practice_cue_shown", { ...gameInfo(now), technique:next.technique,
        entered_count:game.entries.filter(Boolean).length });
    }, 15000);
    return () => clearTimeout(timer);
  }, [available, current, clock, game?.id, game?.entries, game?.notes, game?.inputMode, game?.selected]);
  return {
    cue: available ? current : null,
    dismiss: () => setCue(null),
    // Cell selection dismisses the question. Keep its context until the
    // next board change so the caller can report a committed manual move.
    takeCue: (prev: Game) => {
      const last = pending.current;
      pending.current = null;
      if (last?.id !== prev.id) return;
      return { technique:last.technique, requested_hint:(prev.help?.requests ?? 0) > last.requests,
        saw_answer:(prev.help?.answers ?? 0) > last.answers };
    },
    recover: (next: Game) => {
      const question = prompt(next, true);
      setCue(question);
      return Boolean(question);
    },
  };
}
