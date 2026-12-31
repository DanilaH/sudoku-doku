package ru.danilah.sudokudoku;

/** Pixel bounds of a CSS slot, relative to the padded FrameLayout content.
 * Round inward on both edges and reject stale viewport/rotation measurements. */
final class BannerPlacement {
    final int left, top, width, height;
    final double scale;

    private BannerPlacement(int left, int top, int width, int height, double scale) {
        this.left = left;
        this.top = top;
        this.width = width;
        this.height = height;
        this.scale = scale;
    }

    static BannerPlacement map(double x, double y, double w, double h,
                               double viewportW, double viewportH, int webW, int webH,
                               int webX, int webY, int padX, int padY, int safeW, int safeH) {
        if (!Double.isFinite(x + y + w + h + viewportW + viewportH)
            || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > viewportW || y + h > viewportH
            || webW <= 0 || webH <= 0) return null;
        double scale = webW / viewportW;
        // innerHeight is rounded to an integer CSS pixel in old WebViews.
        if (Math.abs(webH - viewportH * scale) > scale + 1) return null;
        int l = (int)Math.ceil(x * scale), t = (int)Math.ceil(y * scale);
        int r = (int)Math.floor((x + w) * scale), b = (int)Math.floor((y + h) * scale);
        if (r > webW || b > webH || r <= l || b <= t) return null;
        int left = webX - padX + l, top = webY - padY + t;
        if (left < 0 || top < 0 || left + (r - l) > safeW || top + (b - t) > safeH) return null;
        return new BannerPlacement(left, top, r - l, b - t, scale);
    }

    int reserveFor(int creativeHeight) {
        // Budget for fractional rounding at the two edges.
        return creativeHeight <= height ? 0 : (int)Math.ceil((creativeHeight + 2.0) / scale);
    }

    static long revision(Object raw) {
        if (!(raw instanceof Number)) return -1;
        double n = ((Number) raw).doubleValue();
        return n >= 0 && n <= 9007199254740991d && Math.rint(n) == n ? (long)n : -1;
    }
}
