package com.cockro.islandkingdom;

import android.app.Activity;
import android.content.SharedPreferences;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Read the original Pot Duck WebView origin without contacting a remote server or changing its data. */
final class LegacyPotDuck {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String PREF = "potduck_upgrade_archive";
    private static final String KEY = "potduck.v1";
    private final Activity activity;
    private final SharedPreferences archive;
    private WebView reader;
    private String saved;

    LegacyPotDuck(Activity activity) {
        this.activity = activity;
        archive = activity.getSharedPreferences(PREF, Activity.MODE_PRIVATE);
        saved = archive.getString(KEY, null);
    }

    void read(Runnable ready) {
        if (saved != null) { ready.run(); return; }
        reader = new WebView(activity);
        reader.getSettings().setJavaScriptEnabled(true);
        reader.getSettings().setDomStorageEnabled(true);
        reader.getSettings().setAllowFileAccess(false);
        reader.getSettings().setAllowContentAccess(false);
        reader.getSettings().setBlockNetworkLoads(true);
        reader.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (view != reader) return;
                view.evaluateJavascript("(()=>{try{return localStorage.getItem('potduck.v1')}catch(e){return null}})()", result -> {
                    if (view != reader || activity.isDestroyed()) return;
                    try {
                        Object decoded = new JSONTokener(result).nextValue();
                        if (decoded instanceof String && ((String)decoded).length() <= 1048576) {
                            String raw = (String) decoded;
                            JSONObject record = new JSONObject(raw);
                            if (record.optLong("level", 0) >= 1 && archive.edit().putString(KEY, raw).commit()) saved = raw;
                        }
                    } catch (Exception ignored) { }
                    destroy();
                    ready.run();
                });
            }
        });
        reader.loadDataWithBaseURL(ORIGIN, "<!doctype html><html><head><meta charset='utf-8'></head><body></body></html>", "text/html", "UTF-8", null);
    }

    void deliver(WebView village) {
        if (saved == null || activity.isDestroyed()) return;
        village.evaluateJavascript("typeof window.onLegacyPotDuck==='function'&&window.onLegacyPotDuck("+JSONObject.quote(saved)+")", null);
    }

    void destroy() {
        if (reader != null) { reader.destroy(); reader = null; }
    }
}
