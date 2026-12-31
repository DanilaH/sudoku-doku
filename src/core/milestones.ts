import type {Game, State} from "./game";
import {newGameId} from "./compat";
import {openingCell, fillsOtherBox} from "./opening";
import {manualEntry} from "./help";

const origins = ["quick", "difficulty", "next", "today", "calendar", "legacy"] as const;
export type Origin = typeof origins[number];
export interface Attempt {
  id: string;
  source: Origin;
  moved: boolean;
  opening?: "offered" | "first" | "pair" | "ended";
}
export interface Milestone {
  name: "game_started" | "attempt_first_move" | "opening_pair_solved" | "game_completed";
  event_id: string;
  at: number;
  params: Record<string, string | number | boolean>;
}
const limit = 24;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const isId = (value:unknown) => typeof value === "string" && uuid.test(value);
const keys = new Set(["game_id","difficulty","mode","practice_stage","initial_blanks",
  "active_seconds","hints","hint_requests","explanations","answers_shown","attempt_id",
  "source","opening","bank_version","puzzle_id","replay","correct","schema_version","catalog_version"]);

export function validAttempt(a: Attempt) {
  return !!a && isId(a.id) && origins.includes(a.source) && typeof a.moved === "boolean"
    && (a.opening === undefined || ["offered","first","pair","ended"].includes(a.opening));
}

// Malformed diagnostics must never prevent opening a valid save.
export function readableOutbox(raw: unknown, now = Date.now()): Milestone[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-limit).filter(e => e && isId(e.event_id) &&
    ["game_started","attempt_first_move","opening_pair_solved","game_completed"].includes(e.name) &&
    Number.isSafeInteger(e.at) && e.at <= now && now - e.at < 7*86400000 &&
    e.params && typeof e.params === "object" && isId(e.params.attempt_id) &&
    Object.entries(e.params).every(([k,v]) => keys.has(k) &&
      (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) ||
       (typeof v === "string" && v.length <= 128))));
}

export function trackAttempt(game:Game, source:Origin, opening = false):Game {
  if (game.completed || game.attempt) return game;
  // Legacy sessions have no reliable first-move history.
  return {...game, attempt:{id:newGameId(), source, moved:source === "legacy", ...(opening ? {opening:"offered"} : {})}};
}

export function trackMove(before:Game, next:Game):Game {
  const attempt = before.attempt;
  if (!attempt) return next;
  const watching = attempt.opening === "offered" || attempt.opening === "first";
  if (attempt.moved && !watching) return next;
  const entry = manualEntry(before, next);
  let opening = attempt.opening;
  // Count only the exact pair in order. Undo, corrections, the hint button
  // and automatic entries end this observation, never the player's game.
  if (watching && (next.help?.requests || next.entries.some((v, i) => v !== before.entries[i]))) {
    if (!entry || entry.after !== next.solution[entry.cell] || next.help?.requests) opening = "ended";
    else if (opening === "offered" && entry.cell === openingCell) opening = "first";
    else if (opening === "first" && fillsOtherBox(next, entry.cell)) opening = "pair";
    else opening = "ended";
  }
  if (!entry && opening === attempt.opening) return next;
  return {...next,attempt:{...attempt, moved: attempt.moved || !!entry, ...(opening ? {opening} : {})}};
}

export function gameInfo(g:Game) {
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
    ...(g.attempt ? {attempt_id:g.attempt.id, source:g.attempt.source} : {}),
    ...(g.attempt?.opening ? {opening:g.attempt.opening} : {}),
  };
}

export function catalogue(g:Game) {
  return {puzzle_id:g.puzzleId, replay:g.replay, bank_version:g.bankVersion,
    schema_version:2, catalog_version:/^(normal2-|daily2-)/.test(g.puzzleId) ? 2 : 1};
}

export function stage(state:State, previous:Game|null, game:Game, fresh=false):State {
  if (!game.attempt) return state;
  const batch:Milestone[]=[];
  function add(name:Milestone["name"], extra:Milestone["params"]={}) {
    batch.push({name,event_id:newGameId(),at:Date.now(),params:{...gameInfo(game),...extra}});
  }
  if (fresh) add("game_started",catalogue(game));
  if (previous?.attempt && !previous.attempt.moved && game.attempt.moved) {
    const entry=manualEntry(previous,game);
    if (entry) add("attempt_first_move",{correct:entry.after===game.solution[entry.cell]});
  }
  if (previous?.attempt?.opening === "first" && game.attempt.opening === "pair") add("opening_pair_solved");
  if (previous && !previous.completed && game.completed) add("game_completed");
  return batch.length ? {...state,outbox:[...(state.outbox ?? []), ...batch].slice(-limit)} : state;
}

// Only committed snapshots may enqueue work. A subsequent normal write
// removes acknowledged IDs without racing a separate analytics writer.
export class MilestoneDelivery {
  private readonly delivered = new Set<string>();
  private sending = false;
  private latest:Milestone[] = [];
  private retry?: ReturnType<typeof setTimeout>;
  private failures = 0;
  constructor(private send:(item:Milestone)=>Promise<void>) {}

  prepare(state:State):State {
    if (!state.outbox?.length) return state;
    const outbox=readableOutbox(state.outbox).filter(e=>!this.delivered.has(e.event_id));
    return outbox.length===state.outbox.length ? state : {...state,outbox};
  }

  committed(state:State) {
    this.latest=readableOutbox(state.outbox);
    if (!this.sending && !this.retry && this.latest.length) void this.drain();
  }

  private async drain() {
    this.sending=true;
    try {
      for (;;) {
        const item=this.latest.find(e=>!this.delivered.has(e.event_id));
        if (!item) break;
        let timer:ReturnType<typeof setTimeout>|undefined;
        try {
          await Promise.race([this.send(item),new Promise<never>((_,reject)=>{
            timer=setTimeout(()=>reject(Error("Analytics unavailable")),5000);
          })]);
        } finally { clearTimeout(timer); }
        this.delivered.add(item.event_id);
        if(this.delivered.size>96) this.delivered.delete(this.delivered.values().next().value!);
        this.failures=0;
      }
    } catch {
      if (this.latest.length && this.failures++ < 3) {
        this.retry=setTimeout(()=>{this.retry=undefined;void this.drain()},5000*this.failures);
      }
    } finally { this.sending=false; }
  }

  dispose() { this.latest=[]; clearTimeout(this.retry); }
}
