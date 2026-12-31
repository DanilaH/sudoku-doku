package ru.danilah.sudokudoku;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import android.content.Context;
import android.graphics.RectF;
import android.util.AtomicFile;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.File;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class OfflineGameTest {
 private android.webkit.WebView webView(MainActivity a){android.webkit.WebView web=findWebView(a.getWindow().getDecorView());assertNotNull("WebView exists",web);return web;}
 private android.webkit.WebView findWebView(android.view.View view){
  if(view instanceof android.webkit.WebView)return (android.webkit.WebView)view;
  if(view instanceof android.view.ViewGroup){android.view.ViewGroup group=(android.view.ViewGroup)view;for(int i=0;i<group.getChildCount();i++){android.webkit.WebView web=findWebView(group.getChildAt(i));if(web!=null)return web;}}
  return null;
 }
 private void screenshot(String name)throws Exception{
  screenshot(name, null);
 }
 private void screenshot(String name, ActivityScenario<MainActivity> board)throws Exception{
  // WebView DOM changes precede the emulator compositor; wait for the displayed frame.
  InstrumentationRegistry.getInstrumentation().waitForIdleSync();
  Thread.sleep(2000);
  android.graphics.Bitmap bitmap=InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot();
  Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
  // On Android 11 the shell cannot pull another UID's app-specific external files.
  // Read debug screenshots with run-as. Keep the releaseSmoke artifact layout.
  boolean debug = (app.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
  File folder = debug ? new File(app.getFilesDir(), "screenshots") : app.getExternalFilesDir(null);
  assertNotNull(folder);
  assertTrue(folder.isDirectory() || folder.mkdirs());
  File path = new File(folder, name);
  try(java.io.FileOutputStream out=new java.io.FileOutputStream(path)){assertTrue(bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out));}
  try {
   if (board != null) verifyPaintedDigits(board, bitmap);
  } finally { bitmap.recycle(); }
 }
 // A live DOM alone cannot detect missing tiles on legacy Android renderers.
 // Sample the inner 70% of each given cell, excluding grid lines and borders.
 private void verifyPaintedDigits(ActivityScenario<MainActivity> s, android.graphics.Bitmap image)throws Exception {
  String raw = evaluate(s, "JSON.stringify([innerWidth,Array.from(document.querySelectorAll('.board .cell.given'),c=>{const r=c.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})])");
  org.json.JSONArray layout = new org.json.JSONArray((String)new org.json.JSONTokener(raw).nextValue());
  org.json.JSONArray cells = layout.getJSONArray(1);
  int[] origin = new int[2], width = new int[1];
  s.onActivity(a -> { webView(a).getLocationOnScreen(origin); width[0] = webView(a).getWidth(); });
  double scale = width[0] / layout.getDouble(0);
  assertTrue("No givens on board", cells.length() > 0);
  for (int i = 0; i < cells.length(); i++) {
   org.json.JSONArray r = cells.getJSONArray(i);
   int lightest = 0, darkest = 255;
   for (int x = 15; x <= 85; x += 2) {
    for (int y = 15; y <= 85; y += 2) {
     int px = origin[0] + (int)((r.getDouble(0) + r.getDouble(2) * x / 100) * scale);
     int py = origin[1] + (int)((r.getDouble(1) + r.getDouble(3) * y / 100) * scale);
     int light = android.graphics.Color.green(image.getPixel(px, py));
     lightest = Math.max(lightest, light);
     darkest = Math.min(darkest, light);
    }
   }
   assertTrue("Blank given #" + i + " of " + cells.length(), lightest - darkest > 65);
  }
 }
 private String evaluate(ActivityScenario<MainActivity> scenario,String js)throws Exception{
  CountDownLatch latch=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
  scenario.onActivity(a->webView(a).evaluateJavascript(js,v->{result.set(v);latch.countDown();}));
  assertTrue("JS callback",latch.await(5,TimeUnit.SECONDS));return result.get();
 }
 // The DOM can switch to home while Android still displays the preloader.
 // Wait for the actual button before injecting a touch. Missing paint must
 // fail the test even if the element already has a valid bounding box.
 private void waitForHomePaint(ActivityScenario<MainActivity> s)throws Exception{
  waitFor(s,"!!document.querySelector('.new-game .primary:not(:disabled)') && getComputedStyle(document.querySelector('.screen-content')).opacity==='1'");
  RectF button = screenRect(s, ".new-game .primary");
  long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
  while (System.nanoTime() < end) {
   android.graphics.Bitmap frame = InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot();
   if (frame != null) {
    try {
     // Sample the background above the label, away from the rounded corners.
     int blue = 0;
     for (int i=-4; i<=4; i++) {
      int pixel = frame.getPixel((int)(button.centerX() + i * button.width() / 10f), (int)(button.top + button.height() / 5f));
      if (android.graphics.Color.blue(pixel) - android.graphics.Color.red(pixel) > 60) blue++;
     }
     if (blue >= 4) return;
    } finally { frame.recycle(); }
   }
   Thread.sleep(120);
  }
  fail("Home action was not painted");
 }
 private RectF screenRect(ActivityScenario<MainActivity> s,String selector)throws Exception{
  String encoded = evaluate(s,"(()=>{const r=document.querySelector('"+selector+"').getBoundingClientRect();return JSON.stringify([r.left,r.top,r.right,r.bottom,innerWidth])})()");
  org.json.JSONArray rect = new org.json.JSONArray((String)new org.json.JSONTokener(encoded).nextValue());
  int[] offset = new int[2], width = new int[1];
  s.onActivity(a -> { webView(a).getLocationOnScreen(offset); width[0] = webView(a).getWidth(); });
  double scale = width[0] / rect.getDouble(4);
  RectF result = new RectF((float)(rect.getDouble(0)*scale), (float)(rect.getDouble(1)*scale),
                          (float)(rect.getDouble(2)*scale), (float)(rect.getDouble(3)*scale));
  result.offset(offset[0],offset[1]);
  return result;
 }
 private void tap(ActivityScenario<MainActivity> s,String selector)throws Exception{
  RectF screen = screenRect(s,selector);
  long now=android.os.SystemClock.uptimeMillis();android.app.Instrumentation inst=InstrumentationRegistry.getInstrumentation();
  android.view.MotionEvent down=android.view.MotionEvent.obtain(now,now,android.view.MotionEvent.ACTION_DOWN,screen.centerX(),screen.centerY(),0),up=android.view.MotionEvent.obtain(now,now+50,android.view.MotionEvent.ACTION_UP,screen.centerX(),screen.centerY(),0);
  inst.sendPointerSync(down);inst.sendPointerSync(up);down.recycle();up.recycle();
 }
 private void waitFor(ActivityScenario<MainActivity>s,String condition)throws Exception{
  long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(15);
  while(System.nanoTime()<end){if("true".equals(evaluate(s,condition)))return;Thread.sleep(100);}
  fail("Condition timed out: "+condition+"; page="+evaluate(s,"document.body.innerText"));
 }
 @Test public void systemBackReturnsHomeAndExits()throws Exception{
  try(ActivityScenario<MainActivity>s=ActivityScenario.launch(MainActivity.class)){
   waitFor(s,"!!document.querySelector('.new-game')");
   evaluate(s,"document.querySelector('.calendar-link').click()");
   waitFor(s,"!!document.querySelector('.calendar')");
   InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(android.view.KeyEvent.KEYCODE_BACK);
   waitFor(s,"!!document.querySelector('.new-game')");
   AtomicReference<MainActivity> activity=new AtomicReference<>();s.onActivity(activity::set);
   InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(android.view.KeyEvent.KEYCODE_BACK);
   Thread.sleep(1000);
   assertTrue("Back from Home finishes the activity",activity.get().isFinishing());
  }
 }
 private void waitForOpeningCue(ActivityScenario<MainActivity> s)throws Exception{
  waitFor(s, "(()=>{const cue=document.querySelector('.opening-cue');" +
      "if(!cue || !cue.innerText.includes('Какой цифры не хватает'))return false;" +
      "const r=cue.getBoundingClientRect();" +
      "return r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight && " +
      "Array.from(document.querySelectorAll('.board .opening-area'),c=>c.dataset.cell).join(',')==='54,55,56,63,64,65,72,73,74' && " +
      "!document.querySelector('.guide-panel,.entered-digit')})()");
 }
 private void assertOpeningGone(ActivityScenario<MainActivity> s)throws Exception{
  assertEquals("Opening cue should be gone", "true",
      evaluate(s, "!document.querySelector('.opening-cue,.board .opening-area')"));
 }
 @Test public void offlineFirstLaunchAndNativeSaveRestore()throws Exception{
  Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
  new AtomicFile(new File(context.getFilesDir(),"sudoku-v1.json")).delete();
  final int cell = 65;
  try(ActivityScenario<MainActivity>s=ActivityScenario.launch(MainActivity.class)){
   waitForHomePaint(s);
   s.onActivity(a -> {
    int[] xy = new int[2];
    webView(a).getLocationOnScreen(xy);
    android.view.WindowInsets insets = a.getWindow().getDecorView().getRootWindowInsets();
    assertNotNull(insets);
    int top = android.os.Build.VERSION.SDK_INT >= 30
        ? insets.getInsets(android.view.WindowInsets.Type.systemBars()).top
        : insets.getSystemWindowInsetTop();
    assertTrue("WebView below status bar", xy[1] >= top);
   });
   assertEquals("true",evaluate(s,"document.documentElement.scrollHeight <= innerHeight"));
   assertEquals("true",evaluate(s,"document.querySelector('.day-stamp').getBoundingClientRect().right <= document.querySelector('.day-info').getBoundingClientRect().left"));
   screenshot("android-home-06.png");
   evaluate(s,"document.querySelector('.calendar-link').click()");
   waitFor(s,"!!document.querySelector('.page-daily')");Thread.sleep(250);screenshot("store-calendar.png");
   evaluate(s,"document.querySelector('.top button').click()");waitFor(s,"!!document.querySelector('.new-game')");
   evaluate(s,"document.querySelector('.home-links button:last-child').click()");
   waitFor(s,"!!document.querySelector('.trophy-grid')");Thread.sleep(250);screenshot("store-trophies.png");
   evaluate(s,"document.querySelector('.top button').click()");waitFor(s,"!!document.querySelector('.new-game')");
   evaluate(s,"Array.from(document.querySelectorAll('.home-links button')).find(b=>b.innerText==='Статистика').click()");
   waitFor(s,"!!document.querySelector('.stats-metrics')");Thread.sleep(250);screenshot("store-statistics.png");
   evaluate(s,"document.querySelector('.top button').click()");waitFor(s,"!!document.querySelector('.new-game')");
   evaluate(s,"document.querySelector('.home-profile').click()");waitFor(s,"!!document.querySelector('.profile-page')");
   assertEquals("true",evaluate(s,"document.body.innerText.includes('Локальный профиль') && !document.body.innerText.includes('пока недоступно') && !document.body.innerText.includes('Подключить облачное')"));
   screenshot("store-profile.png");
   evaluate(s,"document.querySelector('.top button').click()");waitFor(s,"!!document.querySelector('.new-game')");

   evaluate(s,"document.querySelector('.new-game .choose-difficulty').click()");
   waitFor(s,"!!document.querySelector('.difficulty-list button')");
   evaluate(s,"document.querySelector('.difficulty-list button').click()");
   waitFor(s,"!!document.querySelector('.board') && !document.querySelector('.cell').disabled");
   waitForOpeningCue(s);
   screenshot("android-board.png", s);
   // Observe real bridge completions, including on emulators with no vibrator.
   evaluate(s, "(()=>{window.pulses=[];const cap=window.Capacitor, original=cap.nativePromise;" +
       "cap.nativePromise=function(plugin,method,options){const call=original.apply(this,arguments);" +
       "if(plugin==='DokuNative'&&method==='haptic')call.then(()=>window.pulses.push(options.kind)," +
       "()=>window.pulses.push('rejected'));return call;};})()");
   assertEquals("true",evaluate(s,"(()=>{const r=document.querySelector('.board').getBoundingClientRect();return r.width>0 && Math.abs(r.width-r.height)<=1})()"));
   tap(s,"[data-cell=\""+cell+"\"]");
   waitFor(s,"!!document.querySelector('.cell.selected[data-cell=\"65\"]') && !document.querySelector('[aria-label=\"Ввести 3\"]').disabled");
   waitForOpeningCue(s);
   assertEquals("true",evaluate(s,"document.querySelector('.numpad').getBoundingClientRect().bottom <= innerHeight"));
   tap(s,"[aria-label=\"Ввести 3\"]");
   waitFor(s,"document.querySelector('[data-cell=\""+cell+"\"]').innerText==='3' && document.querySelector('.save-status').innerText==='Сохранено'");
   assertOpeningGone(s);
   waitFor(s,"window.pulses.join(',')==='group'");
   assertEquals("Leave the right box to the player", "true", evaluate(s,
       "document.querySelectorAll('.entered-digit').length===1 && !document.querySelector('.guide-panel') && " +
       "document.querySelector('.entry[data-cell=\"80\"]:not(:disabled)').innerText.trim()===''"));
   assertTrue("Native snapshot exists",new File(context.getFilesDir(),"sudoku-v1.json").exists());
   screenshot("android-game-light.png");
   Thread.sleep(1200);
   evaluate(s,"document.querySelector('[aria-label=\"Пауза\"]').click()");
   waitFor(s,"!!document.querySelector('.pause-cover')");
   String paused=evaluate(s,"document.querySelector('.clock>span').innerText");Thread.sleep(1200);
   assertEquals(paused,evaluate(s,"document.querySelector('.clock>span').innerText"));
   screenshot("android-pause.png");
  }
  try(ActivityScenario<MainActivity>s=ActivityScenario.launch(MainActivity.class)){
   waitFor(s,"!!document.querySelector('.continue')");
   assertEquals("true",evaluate(s,"document.querySelectorAll('.board-preview span').length===81 && document.querySelector('.saved-overview').innerText.includes('Осталось 37 клеток')"));
   waitForHomePaint(s);
   screenshot("android-continue.png");
   evaluate(s,"document.querySelector('.continue').click()");
   waitFor(s,"!!document.querySelector('.board')");
   assertEquals("\"3\"",evaluate(s,"document.querySelector('[data-cell=\""+cell+"\"]').innerText"));
   assertOpeningGone(s);
   evaluate(s,"Array.from(document.querySelectorAll('.tools button')).find(b=>b.innerText==='Отмена').click()");
   waitFor(s,"document.querySelector('[data-cell=\""+cell+"\"]').innerText.trim()==='' && document.querySelector('.save-status').innerText==='Сохранено'");
  }
 }
 @Test public void processDeathRestoresRedoHistory()throws Exception{
  try(ActivityScenario<MainActivity>s=ActivityScenario.launch(MainActivity.class)){
   waitFor(s,"!!document.querySelector('.continue')");evaluate(s,"document.querySelector('.continue').click()");
   waitFor(s,"!!document.querySelector('.board') && !document.querySelector('.cell').disabled");
   evaluate(s,"Array.from(document.querySelectorAll('.secondary-tools button')).find(b=>b.innerText==='Повтор').click()");
   waitFor(s,"document.querySelector('.cell.selected').innerText==='3' && document.querySelector('.save-status').innerText==='Сохранено'");
   screenshot("android-restored.png", s);
  }
 }

 @Test public void dailyLaunchOffline() throws Exception {
  try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
   waitForHomePaint(s);
   tap(s, ".daily-panel .daily-action");
   waitFor(s, "document.querySelectorAll('.board .cell').length === 81 && !!document.querySelector('.cell.entry:not(:disabled)')");
   assertOpeningGone(s);
   screenshot("android-daily.png", s);
  }
 }


 @Test public void guidedPracticeOffline() throws Exception {
  Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
  new AtomicFile(new File(context.getFilesDir(), "sudoku-v1.json")).delete();
  try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
   waitForHomePaint(s);
   tap(s, ".new-game .primary");
   waitFor(s, "document.querySelectorAll('.cell.entry').length === 38 && !!document.querySelector('.tools button:last-child:not(:disabled)')");
   waitForOpeningCue(s);
   tap(s, "[data-cell=\"80\"]");
   waitFor(s, "!!document.querySelector('.cell.selected[data-cell=\"80\"]') && !document.querySelector('.entered-digit')");
   assertOpeningGone(s);
   tap(s, ".tools button:last-child");
   waitFor(s, "document.querySelectorAll('.guide-area').length === 9 && !document.querySelector('.guide-focus')");
   assertOpeningGone(s);
   screenshot("android-hint-question.png", s);
   tap(s, ".guide-primary");
   waitFor(s, "!!document.querySelector('.guide-panel[data-stage=reason]')");
   assertEquals("true", evaluate(s, "document.querySelector('.numpad').getBoundingClientRect().bottom <= innerHeight"));
   screenshot("android-hint-reason.png", s);
   tap(s, "[data-cell=\"65\"]");
   waitFor(s, "!!document.querySelector('.cell.selected[data-cell=\"65\"]')");
   tap(s, "[aria-label=\"Ввести 3\"]");
   waitFor(s, "!!document.querySelector('.entered-digit') && !document.querySelector('.guide-panel')");
   tap(s, "[data-cell=\"80\"]");
   waitFor(s, "document.querySelector('.cell.selected').dataset.cell === '80'");
   tap(s, "[aria-label=\"Ввести 4\"]");
   waitFor(s, "document.querySelectorAll('.entered-digit').length === 2 && document.querySelector('.save-status').innerText === 'Сохранено'");
   screenshot("android-hint-manual.png", s);
   tap(s, ".tools button:last-child");
   waitFor(s, "!!document.querySelector('.guide-skip')");
   tap(s, ".guide-skip");
   waitFor(s, "!!document.querySelector('.guide-panel[data-stage=answer]') && document.querySelectorAll('.entered-digit').length === 2");
   screenshot("android-hint-answer.png", s);
   tap(s, ".guide-primary");
   waitFor(s, "document.querySelectorAll('.entered-digit').length === 3 && document.querySelector('.save-status').innerText === 'Сохранено'");
   tap(s, ".tools button:first-child");
   waitFor(s, "document.querySelectorAll('.entered-digit').length === 2 && document.querySelector('.save-status').innerText === 'Сохранено'");
  }
 }

 // Separate pass on a disposable emulator. Allow vertical scroll on large
 // type, but every primary action must still be reachable and unobstructed.
 @Test public void systemFontActions() throws Exception {
  String scale = InstrumentationRegistry.getArguments().getString("scale");
  assertNotNull(scale);
  try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
   s.onActivity(a -> assertEquals(Float.parseFloat(scale),
       a.getResources().getConfiguration().fontScale, 0.03f));
   waitFor(s, "!!document.querySelector('.new-game .primary:not(:disabled)')");
   checkTargets(s, ".new-game button,.daily-action,.calendar-link,.home-links button", 7);
   screenshot("font-" + scale + "-home.png");
   evaluate(s, "document.querySelector('.new-game .primary').click()");
   waitFor(s, "document.querySelectorAll('.board .cell').length===81 && !!document.querySelector('.entry:not(:disabled)')");
   checkTargets(s, ".tools button,.numpad button", 13);
   screenshot("font-" + scale + "-board.png");
  }
 }
 private void checkTargets(ActivityScenario<MainActivity> s,String selector,int count)throws Exception{
  String script="(()=>{const items=document.querySelectorAll('"+selector+"');if(items.length!=="+count+")return false;" +
      "for(const button of items){button.scrollIntoView({block:'center'});const r=button.getBoundingClientRect();" +
      "if(r.width<24||r.height<24||r.left<-.5||r.right>innerWidth+.5||" +
      "!button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return false;}" +
      "window.scrollTo(0,0);return true})()";
  waitFor(s, script);
 }
}
