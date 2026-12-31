package ru.danilah.sudokudoku;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.yandex.mobile.ads.common.*;
import com.yandex.mobile.ads.interstitial.*;
import java.util.function.BiConsumer;

/** Activity-scoped, UI-thread only. A background preload cannot acquire
 * ownership of a pending show, nor can an old callback settle a new call. */
final class DokuAds {
    private static final long BEFORE_SHOW_MS = 5000;
    private static final long LOAD_MS = 30000;
    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final BiConsumer<String, JSObject> send;
    private final DokuBanner banner;
    private final AdSession.Retry retry = new AdSession.Retry();
    private final Runnable retryLoad = this::preload;
    private boolean initializing, ready, destroyed;
    private boolean active = true;
    private InterstitialAdLoader loader;
    private InterstitialAd cached;
    private Presentation presentation;

    DokuAds(Activity activity, WebView web, BiConsumer<String, JSObject> send) {
        this.activity = activity;
        this.send = send;
        banner = new DokuBanner(activity, web, this::remeasure);
    }

    void prepare() {
        if (ready) { preload(); return; }
        if (initializing || destroyed) return;
        initializing = true;
        try {
            YandexAds.initialize(activity.getApplicationContext(), () -> main.post(() -> {
                if (destroyed || ready) return;
                initializing = false;
                ready = true;
                remeasure();
                preload();
            }));
        } catch (RuntimeException | LinkageError error) {
            initializing = false;
            report("ad_failure", "sdk_init");
        }
    }

    private boolean usable() {
        return ready && active && !destroyed && !activity.isDestroyed()
            && !activity.isFinishing() && presentation == null;
    }

    private void remeasure() {
        if (usable()) send.accept("adsReady", new JSObject());
    }

    JSObject place(PluginCall call) {
        return banner.update(call, usable());
    }

    private void report(String event, String reason) {
        DokuAnalytics.report(event, new JSObject().put("format", "interstitial").put("code", reason).toString());
    }

    private void schedule(long delay) {
        main.removeCallbacks(retryLoad);
        if (usable()) main.postDelayed(retryLoad, delay);
    }

    void preload() {
        if (!usable() || loader != null || cached != null || BuildConfig.INTERSTITIAL_ID.isEmpty()) return;
        long remaining = retry.remaining(SystemClock.elapsedRealtime());
        if (remaining > 0) {
            schedule(remaining);
            return;
        }
        main.removeCallbacks(retryLoad);
        try {
            InterstitialAdLoader request = new InterstitialAdLoader(activity.getApplicationContext());
            loader = request;
            main.postDelayed(loadDeadline, LOAD_MS);
            report("ad_request", "");
            request.loadAd(new AdRequest.Builder(BuildConfig.INTERSTITIAL_ID).build(), new InterstitialAdLoadListener() {
                @Override public void onAdLoaded(InterstitialAd ad) {
                    if (loader != request) return;
                    main.removeCallbacks(loadDeadline);
                    loader = null;
                    cached = ad;
                    retry.reset();
                    report("ad_load", "");
                }
                @Override public void onAdFailedToLoad(AdRequestError e) {
                    if (loader == request) failedLoad(String.valueOf(e.getCode()));
                }
            });
        } catch (RuntimeException | LinkageError error) {
            if (cached == null) failedLoad("load_exception");
        }
    }

    private final Runnable loadDeadline = () -> failedLoad("load_timeout");

    private void clearLoader() {
        main.removeCallbacks(loadDeadline);
        InterstitialAdLoader old = loader;
        loader = null;
        if (old != null) {
            try { old.cancelLoading(); } catch (RuntimeException | LinkageError ignored) {}
        }
    }

    private void failedLoad(String reason) {
        clearLoader();
        report("ad_failure", reason);
        schedule(retry.failed(SystemClock.elapsedRealtime()));
    }

    /** Don't wait on network inventory or open an ad from a late load. */
    void show(PluginCall call) {
        if (!usable() || cached == null || !activity.hasWindowFocus()) {
            call.resolve(new JSObject().put("shown", false));
            preload();
            return;
        }
        Presentation owner = new Presentation(call, cached);
        cached = null;
        presentation = owner;
        banner.hide();
        main.postDelayed(owner.deadline, BEFORE_SHOW_MS);
        try {
            owner.ad.setAdEventListener(owner);
            owner.ad.show(activity);
        } catch (RuntimeException | LinkageError error) {
            if (owner.session.canExpire()) owner.finish("show_exception");
        }
    }

    private final class Presentation implements InterstitialAdEventListener {
        final PluginCall call;
        final InterstitialAd ad;
        final AdSession session = new AdSession();
        final Runnable deadline = () -> {
            if (session.canExpire()) finish("show_timeout");
        };

        Presentation(PluginCall call, InterstitialAd ad) { this.call = call; this.ad = ad; }

        @Override public void onAdShown() {
            if (presentation != this || !session.opened()) return;
            main.removeCallbacks(deadline);
            report("ad_show", "");
        }

        @Override public void onAdImpression(ImpressionData data) {
            if (presentation != this || !session.recordImpression()) return;
            main.removeCallbacks(deadline);
            report("ad_impression", "");
            send.accept("adImpression", new JSObject().put("requestId", call.getString("requestId", "")));
        }

        @Override public void onAdClicked() {}
        @Override public void onAdDismissed() { finish(""); }
        @Override public void onAdFailedToShow(AdError e) { finish("show_failed"); }

        void finish(String reason) {
            if (presentation != this || !session.finish()) return;
            presentation = null;
            main.removeCallbacks(deadline);
            try { ad.setAdEventListener(null); } catch (RuntimeException | LinkageError ignored) {}
            report(reason.isEmpty() ? "ad_dismissed" : "ad_failure", reason);
            call.resolve(new JSObject().put("shown", session.wasShown()).put("impression", session.hadImpression()));
            if (!reason.isEmpty()) retry.failed(SystemClock.elapsedRealtime());
            preload();
        }
    }

    void pause() {
        active = false;
        main.removeCallbacks(retryLoad);
        banner.hide();
    }

    void resume() {
        if (destroyed) return;
        active = true;
        remeasure();
        preload();
    }

    void destroy() {
        destroyed = true;
        main.removeCallbacksAndMessages(null);
        clearLoader();
        cached = null;
        if (presentation != null) presentation.finish("activity_destroyed");
        banner.destroy();
    }
}
