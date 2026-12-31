import type { Game } from "./core/game";
import { event } from "./platform";

import { gameInfo } from "./core/milestones";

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
