package ru.danilah.sudokudoku;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

/** A current updater is not reliable evidence of the first install. */
final class InstallSource {
    private static final String UNKNOWN = "unknown";

    private static String classify(String client) {
        if ("ru.vk.store".equals(client)) return "rustore";
        if ("com.nashstore".equals(client)) return "nashstore";
        return UNKNOWN;
    }

    static String resolve(String saved, long first, long updated, String initiator, String installer) {
        if (saved != null)
            return "rustore".equals(saved) || "nashstore".equals(saved) ? saved : UNKNOWN;
        if (first <= 0 || first != updated) return UNKNOWN;
        String source = classify(initiator);
        return UNKNOWN.equals(source) ? classify(installer) : source;
    }

    @SuppressWarnings("deprecation")
    static String read(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences("install-source", Context.MODE_PRIVATE);
            String saved = prefs.getString("store", null);
            if (saved != null) return resolve(saved, 0, 0, null, null);
            PackageManager pm = context.getPackageManager();
            String name = context.getPackageName();
            PackageInfo app = pm.getPackageInfo(name, 0);
            String initiator = null, installer = null;
            if (app.firstInstallTime == app.lastUpdateTime) {
                if (Build.VERSION.SDK_INT >= 30) {
                    InstallSourceInfo info = pm.getInstallSourceInfo(name);
                    initiator = info.getInitiatingPackageName();
                    installer = info.getInstallingPackageName();
                } else {
                    installer = pm.getInstallerPackageName(name);
                }
            }
            String source = resolve(null, app.firstInstallTime, app.lastUpdateTime, initiator, installer);
            // Only a small normalized category is retained, never raw installer IDs.
            prefs.edit().putString("store", source).apply();
            return source;
        } catch (Exception | LinkageError ignored) {
            return UNKNOWN;
        }
    }
}
