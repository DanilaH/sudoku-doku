let generation = 0;
let context: AudioContext | undefined;
const active = new Set<OscillatorNode>();
let last = -Infinity;
let resuming: Promise<void> | undefined;
let latestCue = 0;

function activate(ctx:AudioContext) {
  if (ctx.state === "running") return Promise.resolve();
  if (!resuming) resuming = ctx.resume().finally(() => { resuming = undefined; });
  return resuming;
}
export function stopSound() {
  generation++;
  for (const o of active) {
    try {
      o.stop();
    } catch {}
  }
  active.clear();
  if (context?.state === "running") void context.suspend().catch(() => {});
}
export type Sound = "select" | "input" | "note" | "erase" | "mode" | "conflict" | "group" | "win";
// Short, damped wooden/mallet tones; generated locally, no audio downloads.
export function playSound(kind: Sound) {
  if (document.hidden) return;
  const now = performance.now();
  if (kind !== "win" && kind !== "group" && now - last < 35) return;
  last = now;
  try {
    context ??= new AudioContext();
    const ctx = context,
      token = generation, cue = ++latestCue;
    void activate(ctx)
      .then(() => {
        if (document.hidden || token !== generation || cue !== latestCue || active.size > 24) return;
        // Never replay a backlog once an audio gesture or device wakes up.
        if (performance.now() - now > (kind === "win" ? 350 : 150)) return;
        // One response per gesture. A duplicate gets a muted tap, a closed
        // group a brief rising pair. No answer is disclosed by sound alone.
        const notes = {
          select: [523], input: [587.33], note: [880], erase: [294],
          mode: [392], conflict: [220], group: [587.33, 880],
          win: [523.25, 659.25, 783.99, 1046.5],
        }[kind];
        const duration = {
          select: 0.035, input: 0.12, note: 0.065, erase: 0.09,
          mode: 0.1, conflict: 0.085, group: 0.2, win: 0.3,
        }[kind];
        notes.forEach((frequency, i) => {
          [1, 2.76].forEach((partial, j) => {
            const o = ctx.createOscillator(),
              gain = ctx.createGain(),
              start = ctx.currentTime + i * 0.085;
            o.type = "sine";
            o.frequency.setValueAtTime(frequency * partial * 1.04, start);
            o.frequency.exponentialRampToValueAtTime(
              frequency * partial,
              start + 0.025,
            );
            const level =
              (kind === "win" ? 0.045 : kind === "select" ? 0.012 : 0.035) *
              (j ? 0.14 : 1);
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(level, start + 0.003);
            gain.gain.exponentialRampToValueAtTime(
              0.0001,
              start + duration / (j ? 2 : 1),
            );
            o.connect(gain);
            gain.connect(ctx.destination);
            active.add(o);
            o.onended = () => {
              active.delete(o);
              o.disconnect();
              gain.disconnect();
            };
            o.start(start);
            o.stop(start + duration);
          });
        });
      })
      .catch(() => {});
  } catch {
    /* Sound is optional; gameplay must remain available. */
  }
}
