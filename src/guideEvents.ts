import type { Game } from "./core/game";
import { event } from "./platform";

export function gameInfo(g: Game) {
  return {
    game_id: g.id,
    difficulty: g.difficulty,
    mode: g.dailyDate ? "daily" : "normal",
    practice_stage: g.practiceStage ?? 0,
    initial_blanks: g.givens.filter(d => !d).length,
    active_seconds: Math.floor(g.activeMs / 1000),
    hints: g.hints,
    hint_requests: g.help?.requests ?? 0,
    explanations: g.help?.explanations ?? 0,
    answers_shown: g.help?.answers ?? 0,
  };
}

// Only these scalar fields cross the bridge. Cell IDs, values, notes and text stay local.
export function guideEvent(name: string, g: Game, source = g.help?.pending) {
  if (!source) return;
  const data = {
    ...gameInfo(g), technique: source.technique, help_stage: source.stage,
    step: source.frame + 1, target_entered: source.targetEntered,
    entered_count: g.entries.filter(Boolean).length,
  };
  void event(name, data);
  if (name === "hint_requested" || name === "hint_applied")
    void event("hint_used", { ...data, applied: name === "hint_applied" });
}
