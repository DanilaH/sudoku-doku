package ru.danilah.sudokudoku;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

// The same test APK drives both installed apps. No links to the app's Java
// classes, no app data injection, and no dependence on one exact puzzle.
@RunWith(AndroidJUnit4.class)
public class UpgradeGameTest {
    private final Instrumentation inst = InstrumentationRegistry.getInstrumentation();
    private final Context app = inst.getTargetContext();
    private Activity activity;
    private static final String SAVED = "document.querySelector('.save-status').textContent==='Сохранено'";

    private WebView browser(View view) {
        if (view instanceof WebView) return (WebView)view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)view;
            for (int i = 0; i < group.getChildCount(); ++i) {
                WebView result = browser(group.getChildAt(i));
                if (result != null) return result;
            }
        }
        return null;
    }

    private String js(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        inst.runOnMainSync(() -> {
            WebView web = browser(activity.getWindow().getDecorView());
            if (web == null) done.countDown();
            else web.evaluateJavascript(script, value -> { result.set(value); done.countDown(); });
        });
        assertTrue("JS callback", done.await(5, TimeUnit.SECONDS));
        return result.get();
    }

    private void until(String condition) throws Exception {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        do {
            if ("true".equals(js(condition))) return;
            Thread.sleep(100);
        } while (System.nanoTime() < end);
        fail("Expected " + condition);
    }

    private String element(String selector) {
        return "document.querySelector(" + JSONObject.quote(selector) + ")";
    }

    private void click(String selector) throws Exception {
        String el = element(selector);
        until("!!" + el + " && !" + el + ".disabled");
        js(el + ".click()");
    }

    private void home() throws Exception {
        click(".top button");
        until("!!document.querySelector('.new-game') && " + SAVED);
    }

    private JSONObject state() throws Exception {
        until(SAVED);
        byte[] raw = Files.readAllBytes(new File(app.getFilesDir(), "sudoku-v1.json").toPath());
        JSONObject s = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        if ("profiles-v1".equals(s.optString("format"))) {
            return s.getJSONObject("profiles").getJSONObject(s.getString("active"));
        }
        return s;
    }

    private void move(int index, int digit, boolean note) throws Exception {
        String selector = "[data-cell='" + index + "']";
        click(selector);
        until(element(selector) + ".classList.contains('selected')");
        click("[aria-label='Ввести " + digit + "']");
        until(element(selector + (note ? " .note-present" : "")) + ".textContent.trim()==='" + digit + "' && " + SAVED);
    }

    private void startBoard(String launch) throws Exception {
        click(launch);
        // A pre-0.15.4 start opened the difficulty dialog. Newer builds go straight to play.
        until("!!document.querySelector('.board,.difficulty-list button')");
        if ("true".equals(js("!!document.querySelector('.difficulty-list button')"))) click(".difficulty-list button");
        until("document.querySelectorAll('.board .cell').length===81 && !!document.querySelector('.entry:not(:disabled)') && " + SAVED);
    }

    private void assertNoOpeningCue() throws Exception {
        assertEquals("A resumed game must not restart the opening lesson", "true",
            js("!document.querySelector('.opening-cue,.board .opening-area')"));
    }

    private int empty(JSONObject game, int start) throws Exception {
        JSONArray givens = game.getJSONArray("givens");
        for (int i = start; i < givens.length(); i++) if (givens.getInt(i) == 0) return i;
        throw new AssertionError("Missing empty cell");
    }

    private String witness(JSONObject save) throws Exception {
        assertFalse(save.getJSONObject("settings").getBoolean("showTimer"));
        JSONObject normal = save.getJSONObject("normal"), daily = save.getJSONObject("daily");
        assertEquals(1, daily.length());
        assertTrue(normal.getJSONArray("undo").length() >= 2);
        assertEquals(1, normal.getJSONArray("redo").length());
        JSONArray summary = new JSONArray();
        for (JSONObject game : new JSONObject[]{normal, daily.getJSONObject(daily.keys().next())}) {
            summary.put(game.getString("id")).put(game.getString("puzzleId")).put(game.optString("dailyDate"));
            for (String key : new String[]{"givens", "entries", "notes", "undo", "redo"})
                summary.put(game.getJSONArray(key));
        }
        return summary.toString();
    }

    @Before public void launch() throws Exception {
        Intent intent = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
        assertNotNull(intent);
        activity = inst.startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        until("!!document.querySelector('.new-game .primary:not(:disabled)')");
    }

    @After public void close() {
        if (activity != null) inst.runOnMainSync(activity::finish);
    }

    @Test public void createProgress() throws Exception {
        click("[aria-label='Настройки']");
        until("!!document.querySelector('.setting input')");
        js("Array.from(document.querySelectorAll('.setting')).find(el=>el.textContent.includes('Показывать таймер')).querySelector('input').click()");
        home();
        startBoard(".new-game .primary");
        JSONObject normal = state().getJSONObject("normal");
        int a = empty(normal, 0), b = empty(normal, a + 1), c = empty(normal, b + 1);
        JSONArray answers = normal.getJSONArray("solution");
        move(a, answers.getInt(a), false);
        click("[aria-label='Заметки']");
        move(b, answers.getInt(b), true);
        click("[aria-label='Заметки']");
        move(c, answers.getInt(c), false);
        click(".tools button:first-child");
        until("document.querySelectorAll('.entered-digit').length===1 && " + SAVED);
        home();
        startBoard(".daily-action,.daily-panel .primary");
        JSONObject day = state().getJSONObject("current");
        assertTrue(day.has("dailyDate"));
        int index = empty(day, 0);
        move(index, day.getJSONArray("solution").getInt(index), false);
        home();
        assertTrue(app.getSharedPreferences("upgrade-test", 0).edit().putString("witness", witness(state())).commit());
    }

    @Test public void verifyProgress() throws Exception {
        String haptics = "Array.from(document.querySelectorAll('.setting')).find(el=>el.textContent.includes('Вибрация')).querySelector('input')";
        click("[aria-label='Настройки']");
        until("!!document.querySelector('.setting input')");
        until(haptics + ".checked");
        js(haptics + ".click()");
        until("!" + haptics + ".checked && " + SAVED);
        home();
        assertFalse(state().getJSONObject("settings").getBoolean("haptics"));
        String expected = app.getSharedPreferences("upgrade-test", 0).getString("witness", null);
        assertNotNull("Existing test progress must survive the install", expected);
        startBoard(".continue");
        assertEquals(expected, witness(state()));
        until("!document.querySelector('.clock span') && document.querySelectorAll('.entered-digit').length===1 && !!document.querySelector('.note-present')");
        assertNoOpeningCue();
        js("Array.from(document.querySelectorAll('.secondary-tools button')).find(b=>b.textContent.trim()==='Повтор').click()");
        until("document.querySelectorAll('.entered-digit').length===2 && " + SAVED);
        click(".tools button:first-child");
        until("document.querySelectorAll('.entered-digit').length===1 && " + SAVED);
        assertEquals(expected, witness(state()));
        home();
        startBoard("true".equals(js("!!document.querySelector('.archive-resume')")) ? ".archive-resume" : ".daily-action");
        until("document.querySelectorAll('.entered-digit').length===1");
        assertNoOpeningCue();
        assertEquals(expected, witness(state()));
        assertFalse(state().getJSONObject("settings").getBoolean("haptics"));
    }
}
