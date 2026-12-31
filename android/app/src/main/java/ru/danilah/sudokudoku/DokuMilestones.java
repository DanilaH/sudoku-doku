package ru.danilah.sudokudoku;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.PluginCall;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

/** Acknowledges local SDK acceptance, not delivery to the network. */
final class DokuMilestones {
    private DokuMilestones() {}

    static synchronized void accept(Context context, PluginCall call) {
        try {
            String params = call.getString("params", "{}");
            String id = new JSONObject(params).getString("event_id");
            if (!UUID.fromString(id).toString().equals(id)) throw new IllegalArgumentException();
            SharedPreferences prefs = context.getSharedPreferences("doku-events", Context.MODE_PRIVATE);
            JSONArray ids = new JSONArray(prefs.getString("accepted", "[]"));
            for (int i = 0; i < ids.length(); i++) {
                if (id.equals(ids.getString(i))) {
                    call.resolve();
                    return;
                }
            }
            String name = call.getString("name", "");
            if (!DokuAnalytics.report(name, params)) {
                call.reject("Analytics unavailable");
                return;
            }
            ids.put(id);
            while (ids.length() > 96) ids.remove(0);
            prefs.edit().putString("accepted", ids.toString()).apply();
            if (BuildConfig.DEBUG) android.util.Log.i("DokuMilestones", name);
            call.resolve();
        } catch (Exception failure) {
            call.reject("Could not accept milestone");
        }
    }
}
