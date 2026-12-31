package ru.danilah.sudokudoku;

import android.os.Build;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name="DokuNative")
public class DokuNativePlugin extends Plugin {
 private final ExecutorService disk=Executors.newSingleThreadExecutor();
 private final HapticPolicy haptics = new HapticPolicy();
 private AtomicFile save;
 private DokuAds ads;
 @Override public void load(){
  save=new AtomicFile(new File(getContext().getFilesDir(),"sudoku-v1.json"));
  if (BuildConfig.ADS_ENABLED && !BuildConfig.FORCE_NO_FILL) getActivity().runOnUiThread(() -> {
   if (getActivity().isDestroyed()) return;
   try {
    ads = new DokuAds(getActivity(), getBridge().getWebView(), this::notifyListeners);
   } catch (RuntimeException | LinkageError ignored) {
    // Optional SDK problems must not prevent creating the local board.
   }
  });
 }
 private void runDisk(PluginCall call,Runnable task){try{disk.execute(task);}catch(java.util.concurrent.RejectedExecutionException e){call.reject("Activity is closing; previous confirmed save is retained",e);}}
 @PluginMethod public void read(PluginCall call){runDisk(call,()->{try{JSObject result=new JSObject();if(!save.getBaseFile().exists()&&!new File(save.getBaseFile()+".bak").exists()){result.put("value",org.json.JSONObject.NULL);}else{result.put("value",new String(save.readFully(),StandardCharsets.UTF_8));}call.resolve(result);}catch(Exception e){call.reject("Не удалось прочитать сохранение",e);}});}
 @PluginMethod public void write(PluginCall call){String value=call.getString("value");if(value==null){call.reject("Missing value");return;}runDisk(call,()->{FileOutputStream stream=null;try{stream=save.startWrite();stream.write(value.getBytes(StandardCharsets.UTF_8));save.finishWrite(stream);call.resolve();}catch(Exception e){if(stream!=null)save.failWrite(stream);call.reject("Не удалось записать сохранение",e);}});}
 @PluginMethod public void keepAwake(PluginCall call){getActivity().runOnUiThread(()->{if(Boolean.TRUE.equals(call.getBoolean("enabled",false)))getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);call.resolve();});}
 @PluginMethod public void haptic(PluginCall call) {
  String kind = call.getString("kind");
  long requested = SystemClock.elapsedRealtime();
  getBridge().executeOnMainThread(() -> {
   try {
    View view = getBridge().getWebView();
    if (view != null && view.isShown() && view.hasWindowFocus() &&
        haptics.accept(kind, requested, SystemClock.elapsedRealtime())) {
     int effect = HapticFeedbackConstants.KEYBOARD_TAP;
     if (Build.VERSION.SDK_INT >= 30 && !"input".equals(kind)) {
      effect = HapticFeedbackConstants.CONFIRM;
     }
     // The system and the view can decline this request. Do not force or retry it.
     view.performHapticFeedback(effect);
    }
   } catch (RuntimeException | LinkageError ignored) {
    // Haptics are optional, including on devices with vendor WebViews.
   } finally {
    call.resolve();
   }
  });
 }
 @PluginMethod public void mark(PluginCall call) {
  MainActivity activity = (MainActivity) getActivity();
  String stage = call.getString("stage"), detail = call.getString("detail", "");
  activity.runOnUiThread(() -> activity.startup.mark(stage, detail));
  call.resolve();
 }
 @PluginMethod public void event(PluginCall call) {
  String name = call.getString("name", "event");
  if ("attempt_first_move".equals(name) || "opening_pair_solved".equals(name) || "game_completed".equals(name) || "game_started".equals(name)) {
   DokuMilestones.accept(getContext(), call);
   return;
  }
  // QA verifies that the real bridge receives the ordered steps, without logging parameters.
  if (BuildConfig.DEBUG && name != null && name.matches("hint_(requested|explained|answer_shown|applied|manual_target|manual_next)"))
   android.util.Log.i("DokuGuidance", name);
  if (name != null && !name.startsWith("boot_"))
   DokuAnalytics.report(name, call.getString("params", "{}"));
  call.resolve();
 }
 @PluginMethod public void prepareAd(PluginCall call) {
  getActivity().runOnUiThread(() -> {
   // The web app asks after loading local progress. No startup wait on an ad SDK.
   call.resolve();
   if (ads != null) ads.prepare();
  });
 }

 @PluginMethod public void showAd(PluginCall call) {
  getActivity().runOnUiThread(() -> {
   if (ads == null) call.resolve(new JSObject().put("shown", false));
   else ads.show(call);
  });
 }

 @PluginMethod public void banner(PluginCall call) {
  getActivity().runOnUiThread(() -> call.resolve(ads == null ? new JSObject() : ads.place(call)));
 }

 @Override protected void handleOnPause() {
  haptics.pause();
  if (ads != null) ads.pause();
  getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
 }

 @Override protected void handleOnResume() {
  haptics.resume(SystemClock.elapsedRealtime());
  if (ads != null) ads.resume();
 }

 @Override protected void handleOnDestroy() {
  haptics.pause();
  if (ads != null) ads.destroy();
  ads = null;
  disk.shutdown();
 }
}
