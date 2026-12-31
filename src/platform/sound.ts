import desk from "./desk.wav?inline";

let buffer: Promise<AudioBuffer> | undefined;
let context: AudioContext | undefined;
const active = new Set<AudioBufferSourceNode>();
let last = -Infinity;
let resuming: Promise<void> | undefined;
let latestCue = 0;

function activate(ctx:AudioContext) {
  if (ctx.state === "running") return Promise.resolve();
  if (!resuming) resuming = ctx.resume().finally(() => { resuming = undefined; });
  return resuming;
}
export function stopSound() {
  latestCue++; last = -Infinity;
  for (const o of active) {
    try {
      o.stop();
    } catch {}
  }
  active.clear();
  if (context?.state === "running") void context.suspend().catch(() => {});
}
export type Sound = "select" | "input" | "note" | "erase" | "mode" | "conflict" | "group" | "win";
// Four 160 ms slots of original Sound recordings in one embedded WAV.
// Tuples are [slot, playback speed, level, delay in seconds].
const tick = 0, wood = 1, graphite = 2, rubber = 3;
const cues: Record<Sound, readonly [number, number, number, number][]> = {
  select: [[tick, 1, .8, 0]],
  input: [[wood, 1, .86, 0]],
  note: [[graphite, 1, .8, 0]],
  erase: [[rubber, 1, 1.25, 0]],
  mode: [[tick, .85, 1.2, 0]],
  conflict: [[wood, .73, .57, 0]],
  group: [[wood, 1, 1, 0], [wood, 1.23, .52, .092]],
  win: [[wood, .94, .98, 0], [wood, 1.1, .78, .105], [wood, 1.31, .64, .245]],
};
function load(ctx: AudioContext) {
  if (!buffer) {
    const bytes = atob(desk.slice(desk.indexOf(",") + 1));
    buffer = ctx.decodeAudioData(Uint8Array.from(bytes, c => c.charCodeAt(0)).buffer)
      .catch(err => { buffer = undefined; throw err; });
  }
  return buffer;
}

export function playSound(kind: Sound) {
  if (document.hidden) return;
  const now = performance.now();
  if (kind !== "win" && kind !== "group" && now - last < 35) return;
  last = now;
  try {
    context ??= new AudioContext();
    const ctx = context, cue = ++latestCue;
    void activate(ctx).then(async () => {
      // A suspended WebView may wake long after the gesture.
      if (cue !== latestCue || document.hidden) return;
      const sample = await load(ctx);
      if (cue !== latestCue || document.hidden || active.size > 20 ||
          performance.now() - now > (kind === "win" ? 350 : 150)) return;
      const start = ctx.currentTime;
      for (const [slot, speed, level, delay] of cues[kind]) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = sample;
        source.playbackRate.value = speed;
        gain.gain.value = level;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => {
          active.delete(source);
          source.disconnect();
          gain.disconnect();
        };
        source.start(start + delay, slot * .16, .16);
        active.add(source);
      }
    }).catch(() => {});
  } catch { /* Sound is optional. */ }
}
