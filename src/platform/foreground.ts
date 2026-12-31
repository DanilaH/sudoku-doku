export type Blocker = 'focus' | 'hidden' | 'page' | 'android' | 'platform';

// Independent sources can pause and resume out of order. A completed ad
// can yield navigation only once, after the last external hold is cleared.
export class Foreground {
  private readonly holds = new Set<Blocker>();
  private pending?: () => void;
  get blocked() { return this.holds.size > 0; }
  get reason() { return this.holds.values().next().value; }

  set(reason: Blocker, blocked: boolean) {
    if (blocked) this.holds.add(reason);
    else this.holds.delete(reason);
    if (!this.blocked && this.pending) {
      const resume = this.pending;
      this.pending = undefined;
      resume();
    }
  }

  whenActive(resume: () => void) {
    if (this.blocked) this.pending = resume;
    else resume();
  }

  cancel() { this.pending = undefined; }
}
