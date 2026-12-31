package ru.danilah.sudokudoku;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.WebViewListener;
import java.util.UUID;

/** One Activity creation, including failures before the Capacitor bridge exists.
 * Confined to the UI thread. Independent of the game's saved event journal. */
final class DokuStartup extends WebViewListener {
  private static final long TIMEOUT_MS = 12000;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private final long created = SystemClock.elapsedRealtime();
  private final String id = UUID.randomUUID().toString();
  private String phase = "native", version = "unknown", uuidApi = "unknown";
  private String screen, state;
  private boolean visible, js, ready, board, tap, interrupted, timedOut, destroyed;
  private long resumedAt = -1, activeMs;
  private String error, position;
  private final Runnable timeout = () -> {
    if (waiting() && !timedOut && resumedAt >= 0) {
      timedOut = true;
      report("boot_timeout", "foreground_deadline");
    }
  };

  private String installer = "unknown", cloneApi = "unknown", route;
  private long waitSince;
  private boolean move;

  // Allow time for the menu and the first requested board separately.
  // Never count time spent choosing a difficulty or thinking as a hang.
  private boolean waiting() {
    return !destroyed && (!ready || (route != null && !board));
  }

  private long foregroundMs() {
    return activeMs + (resumedAt < 0 ? 0 : SystemClock.elapsedRealtime() - resumedAt);
  }

  private void arm() {
    handler.removeCallbacks(timeout);
    if (waiting() && resumedAt >= 0 && !timedOut)
      handler.postDelayed(timeout, Math.max(0, TIMEOUT_MS - (foregroundMs() - waitSince)));
  }


  // Android 10's original WebView 74 can leave layers from the previous
  // screen over a fully interactive board. Only this combination needs
  // software rasterization. Newer providers keep hardware acceleration.
  boolean needsSoftwareLayer() {
    return Build.VERSION.SDK_INT == 29 && version.startsWith("74.");
  }

  @SuppressWarnings("deprecation")
  @android.annotation.SuppressLint("WebViewApiAvailability") // minSdk 26 exposes this API.
  void start(Context context) {
    try {
      PackageInfo pkg = WebView.getCurrentWebViewPackage();
      if (pkg != null && pkg.versionName != null && pkg.versionName.matches("[0-9.]{1,40}"))
        version = pkg.versionName;
    } catch (RuntimeException | LinkageError ignored) { /* Provider may be missing. */ }
    try {
      String name = Build.VERSION.SDK_INT >= 30
        ? context.getPackageManager().getInstallSourceInfo(context.getPackageName()).getInstallingPackageName()
        : context.getPackageManager().getInstallerPackageName(context.getPackageName());
      if ("ru.vk.store".equals(name)) installer = "rustore";
    } catch (Exception | LinkageError ignored) { /* No attribution. */ }
    report("boot_start", null);
  }

  void resume() {
    if (destroyed || resumedAt >= 0) return;
    resumedAt = SystemClock.elapsedRealtime();
    arm();
  }

  void pause() {
    if (resumedAt < 0) return;
    handler.removeCallbacks(timeout);
    activeMs += SystemClock.elapsedRealtime() - resumedAt;
    resumedAt = -1;
    if (waiting() && !interrupted) {
      interrupted = true;
      report("boot_interrupted", "activity_pause");
    }
  }

  void destroy() {
    destroyed = true;
    handler.removeCallbacks(timeout);
  }

  @Override public void onPageCommitVisible(WebView view, String url) { visible = true; }
  @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
    fail(detail.didCrash() ? "renderer_crash" : "renderer_killed");
    return false; // Observing is not recovery. Preserve Capacitor's handling.
  }

  void fail(String reason) {
    if (destroyed || move || error != null) return;
    error = reason;
    report("boot_error", reason);
  }

  // Only accept short enumerated values and line:column in the entry chunk.
  void mark(String stage, String detail) {
    if (destroyed || stage == null || detail == null || detail.length() > 40) return;
    switch (stage) {
      case "js":
        if (js || ready || !detail.matches("(native|random_values|limited)[+](clone|fallback)")) return;
        js = true;
        phase = "script";
        uuidApi = detail.substring(0, detail.indexOf('+'));
        cloneApi = detail.substring(detail.indexOf('+') + 1);
        report("boot_js", null);
        break;
      case "phase":
        if (!ready && detail.matches("modules|storage|content|platform|render")) phase = detail;
        break;
      case "error":
        if (error != null) return;
        String[] parts = detail.split("@", -1);
        if (!parts[0].matches("script_load|syntax|type|reference|security|quota|range|rejection|exception|load_failed|save_failed")) return;
        if (parts.length == 2 && parts[1].matches("[0-9]{1,7}:[0-9]{1,7}"))
          position = parts[1];
        fail(parts[0]);
        break;
      case "ready":
        if (ready || !detail.matches("(home|board)_(fresh|restored)")) return;
        ready = true;
        screen = detail.substring(0, detail.indexOf('_'));
        state = detail.substring(detail.indexOf('_') + 1);
        if (route == null) phase = "ready";
        report("boot_ready", null);
        arm();
        break;
      case "request":
        if (route != null || !detail.matches("normal|daily|resume|resume_daily")) return;
        phase = "opening_board";
        route = detail;
        error = position = null;
        interrupted = timedOut = false;
        waitSince = foregroundMs();
        report("boot_board_requested", null);
        arm();
        break;
      case "board":
        if (board || !ready || route == null) return;
        board = true;
        phase = "board";
        handler.removeCallbacks(timeout);
        report("boot_board_ready", null);
        break;
      case "tap":
        if (tap || !board) return;
        tap = true;
        phase = "input";
        report("boot_first_tap", null);
        break;
      case "move":
        if (move || !board || !detail.matches("correct|incorrect")) return;
        move = true;
        phase = "saved";
        report("boot_first_move", detail);
        break;
    }
  }

  private void report(String name, String reason) {
    try {
      JSObject data = new JSObject();
      data.put("boot_id", id);
      data.put("phase", phase);
      data.put("elapsed_ms", SystemClock.elapsedRealtime() - created);
      data.put("foreground_ms", foregroundMs());
      data.put("app_version", BuildConfig.VERSION_NAME);
      data.put("app_build", BuildConfig.VERSION_CODE);
      data.put("build_channel", BuildConfig.BUILD_TYPE);
      data.put("install_store", installer);
      data.put("android_api", Build.VERSION.SDK_INT);
      data.put("webview_version", version);
      data.put("render_mode", needsSoftwareLayer() ? "software" : "default");
      data.put("webview_major", version.split("\\.")[0]);
      data.put("page_visible", visible);
      data.put("uuid_api", uuidApi);
      data.put("clone_api", cloneApi);
      data.put("timed_out", timedOut);
      if (reason != null) data.put("reason", reason);
      if (position != null && "boot_error".equals(name)) data.put("js_position", position);
      if (screen != null) data.put("entry_screen", screen);
      if (state != null) data.put("entry_state", state);
      if (route != null) {
        data.put("route", route);
        data.put("since_request_ms", foregroundMs() - waitSince);
      }
      if (BuildConfig.DEBUG) android.util.Log.i("DokuStartup", name + " " + data);
      DokuAnalytics.report(name, data.toString());
    } catch (RuntimeException | LinkageError ignored) { /* No effect on play. */ }
  }
}
