package ru.danilah.sudokudoku;

/** Only the host on the UI thread may start/close a session. The exact
 * session belongs to one presentation, independently of preload retries. */
final class AdSession {
    private boolean shown, impression, finished;

    boolean opened() {
        if (shown || finished) return false;
        shown = true;
        return true;
    }

    boolean recordImpression() {
        if (impression || finished) return false;
        shown = impression = true;
        return true;
    }

    boolean canExpire() { return !finished && !shown; }
    boolean wasShown() { return shown; }
    boolean hadImpression() { return impression; }

    boolean finish() {
        if (finished) return false;
        finished = true;
        return true;
    }

    /** No immediate callback/request loop on no-fill. Use elapsed time. */
    static final class Retry {
        private int failures;
        private long next;

        long remaining(long now) { return Math.max(0L, next - now); }
        long failed(long now) {
            long wait = 15000L << Math.min(failures, 4);
            if (failures < 4) failures++;
            next = now + wait;
            return wait;
        }
        void reset() { failures = 0; next = 0; }
    }
}
