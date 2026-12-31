package ru.danilah.sudokudoku;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.yandex.mobile.ads.banner.*;
import com.yandex.mobile.ads.common.*;

/** Measured native view. A hidden slot never authorizes a load or retry.
 * Keep a compatible creative across temporary pauses, hints and dialogs. */
final class DokuBanner {
    private final Activity activity;
    private final WebView web;
    private final FrameLayout parent;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AdSession.Retry retry = new AdSession.Retry();
    private final Runnable remeasure;
    private final Runnable deadline = () -> fail("load_timeout");
    private final View.OnLayoutChangeListener layout;
    private long lastRevision = -1;
    private int width, height;
    private BannerAdView current;
    private boolean wanted;
    private String lastRejection;

    DokuBanner(Activity activity, WebView web, Runnable remeasure) {
        this.activity = activity;
        this.web = web;
        this.parent = activity.findViewById(android.R.id.content);
        this.remeasure = remeasure;
        layout = (v, l, t, r, b, oldL, oldT, oldR, oldB) -> {
            if (l != oldL || t != oldT || r != oldR || b != oldB) {
                hide();
                remeasure.run();
            }
        };
        web.addOnLayoutChangeListener(layout);
    }

    private void report(String name, String reason) {
        DokuAnalytics.report(name, new JSObject().put("format", "banner").put("code", reason).toString());
    }

    private void reject(String reason) {
        hide();
        if (!reason.equals(lastRejection)) report("ad_slot_rejected", reason);
        lastRejection = reason;
    }

    private BannerPlacement measure(PluginCall call) {
        int[] webLoc = new int[2], rootLoc = new int[2];
        web.getLocationOnScreen(webLoc);
        parent.getLocationOnScreen(rootLoc);
        JSObject data = call.getData();
        return BannerPlacement.map(data.optDouble("left"), data.optDouble("top"),
            data.optDouble("width"), data.optDouble("height"),
            data.optDouble("viewportWidth"), data.optDouble("viewportHeight"),
            web.getWidth(), web.getHeight(), webLoc[0] - rootLoc[0], webLoc[1] - rootLoc[1],
            parent.getPaddingLeft(), parent.getPaddingTop(),
            parent.getWidth() - parent.getPaddingLeft() - parent.getPaddingRight(),
            parent.getHeight() - parent.getPaddingTop() - parent.getPaddingBottom());
    }

    JSObject update(PluginCall call, boolean usable) {
        JSObject response = new JSObject();
        long revision = BannerPlacement.revision(call.getData().opt("revision"));
        if (revision <= lastRevision) return response;
        lastRevision = revision;
        if (!usable || !Boolean.TRUE.equals(call.getBoolean("visible", false)) || BuildConfig.BANNER_ID.isEmpty()) {
            hide();
            return response;
        }
        try {
            BannerPlacement slot = measure(call);
            float density = activity.getResources().getDisplayMetrics().density;
            if (slot == null || slot.width < 280 * density) {
                reject(slot == null ? "bounds" : "width");
                return response;
            }
            BannerAdSize size = BannerAdSize.sticky(activity, (int)Math.floor(slot.width / density));
            int w = size.getWidthInPixels(activity), h = size.getHeightInPixels(activity);
            if (w <= 0 || h <= 0 || w > slot.width) {
                reject("sdk_size");
                return response;
            }
            if (slot.reserveFor(h) > 0) {
                reject("needs_height");
                return response.put("requiredHeight", slot.reserveFor(h));
            }
            if (width != w || height != h) {
                releaseView();
                width = w;
                height = h;
                retry.reset();
            }
            lastRejection = null;
            wanted = true;
            main.removeCallbacks(remeasure);
            long wait = retry.remaining(SystemClock.elapsedRealtime());
            if (wait > 0) {
                main.postDelayed(remeasure, wait);
                return response;
            }
            int x = slot.left + (slot.width - w) / 2, y = slot.top + (slot.height - h) / 2;
            if (current == null) {
                current = new BannerAdView(activity);
                current.setAdSize(size);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h, Gravity.TOP | Gravity.LEFT);
                lp.leftMargin = x;
                lp.topMargin = y;
                parent.addView(current, lp);
                load(current);
            } else {
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams)current.getLayoutParams();
                if (lp.leftMargin != x || lp.topMargin != y) {
                    lp.leftMargin = x;
                    lp.topMargin = y;
                    current.setLayoutParams(lp);
                }
                current.setVisibility(View.VISIBLE);
            }
        } catch (RuntimeException | LinkageError error) {
            fail("banner_exception");
        }
        return response;
    }

    private void load(BannerAdView request) {
        request.setBannerAdEventListener(new BannerAdEventListener() {
            @Override public void onAdLoaded() {
                if (current != request) return;
                main.removeCallbacks(deadline);
                retry.reset();
                report("ad_load", "");
            }
            @Override public void onAdFailedToLoad(AdRequestError e) {
                if (current == request) fail(String.valueOf(e.getCode()));
            }
            @Override public void onAdClicked() {}
            @Override public void onImpression(ImpressionData data) {
                if (current == request) report("ad_impression", "");
            }
        });
        report("ad_request", "");
        main.postDelayed(deadline, 30000);
        request.loadAd(new AdRequest.Builder(BuildConfig.BANNER_ID).build());
    }

    private void fail(String reason) {
        report("ad_failure", reason);
        releaseView();
        long delay = retry.failed(SystemClock.elapsedRealtime());
        main.removeCallbacks(remeasure);
        if (wanted) main.postDelayed(remeasure, delay);
    }

    void hide() {
        wanted = false;
        main.removeCallbacks(remeasure);
        if (current != null) current.setVisibility(View.INVISIBLE);
    }

    private void releaseView() {
        main.removeCallbacks(deadline);
        BannerAdView old = current;
        current = null;
        if (old == null) return;
        parent.removeView(old);
        try {
            old.setBannerAdEventListener(null);
            old.destroy();
        } catch (RuntimeException | LinkageError ignored) {}
    }

    void destroy() {
        web.removeOnLayoutChangeListener(layout);
        main.removeCallbacksAndMessages(null);
        releaseView();
    }
}
