package ru.danilah.sudokudoku;

import android.app.Application;
import io.appmetrica.analytics.AppMetrica;
import io.appmetrica.analytics.AppMetricaConfig;

/** Shared by the Activity and the Capacitor plugin. Never active in QA builds. */
final class DokuAnalytics {
    private static volatile boolean enabled;

    private DokuAnalytics() {}

    static synchronized void initialize(Application application) {
        if (enabled || BuildConfig.APPMETRICA_KEY.isEmpty()) return;
        try {
            AppMetrica.activate(application, AppMetricaConfig.newConfigBuilder(BuildConfig.APPMETRICA_KEY)
                .withLocationTracking(false).build());
            enabled = true;
            AppMetrica.enableActivityAutoTracking(application);
        } catch (RuntimeException | LinkageError ignored) {
            // Diagnostics must not prevent starting a game.
        }
    }

    static boolean report(String name, String params) {
        if (!enabled) return BuildConfig.APPMETRICA_KEY.isEmpty();
        try {
            AppMetrica.reportEvent(name, params);
            return true;
        } catch (RuntimeException | LinkageError ignored) {
            return false;
        }
    }
}
