package ru.danilah.sudokudoku;

// Accessed only on the UI thread. Never replay feedback after a slow frame or a pause.
final class HapticPolicy {
    private long activeSince = Long.MAX_VALUE;
    private long nextAllowed;

    void pause() { activeSince = Long.MAX_VALUE; }
    void resume(long now) { activeSince = now; }

    boolean accept(String kind, long requested, long now) {
        if (!"input".equals(kind) && !"group".equals(kind) && !"win".equals(kind)) return false;
        if (requested < activeSince || now < nextAllowed || now - requested > 150) return false;
        nextAllowed = now + 50;
        return true;
    }
}
