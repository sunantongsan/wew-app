package com.cockro.islandkingdom;

import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.test.InstrumentationTestCase;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** This is a fixture, not a live account. Use a real 117 -> 118 install test before release, too. */
public class LegacyUpgradeTest extends InstrumentationTestCase {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String OLD = "{\"level\":49,\"stars\":{\"1\":3,\"2\":2},\"bonus\":5,\"spent\":3,\"pots\":[\"silver\",\"gold\"],\"outfits\":[\"chef\"]}";
    private final AtomicReference<WebView> oldView = new AtomicReference<>();

    public void testLegacyOriginArchiveAndReadOnly() throws Exception {
        Instrumentation inst = getInstrumentation();
        Context target = inst.getTargetContext();
        CountDownLatch seeded = new CountDownLatch(1);
        target.getSharedPreferences("potduck_upgrade_archive", Context.MODE_PRIVATE).edit().clear().commit();
        runTestOnUiThread(() -> {
            WebView w = new WebView(target);
            oldView.set(w);
            w.getSettings().setJavaScriptEnabled(true);
            w.getSettings().setDomStorageEnabled(true);
            w.getSettings().setBlockNetworkLoads(true);
            w.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView v, String url) {
                    v.evaluateJavascript("localStorage.setItem('potduck.v1',"+JSONObject.quote(OLD)+")", r -> seeded.countDown());
                }
            });
            w.loadDataWithBaseURL(ORIGIN,"<!doctype html><html></html>","text/html","UTF-8",null);
        });
        assertTrue("old origin fixture not seeded",seeded.await(25,TimeUnit.SECONDS));
        Intent intent = new Intent(target,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity main = (MainActivity) inst.startActivitySync(intent);
        try {
            String backup = null;
            for (int i=0;i<60 && backup==null;i++) {
                backup = target.getSharedPreferences("potduck_upgrade_archive", Context.MODE_PRIVATE).getString("potduck.v1",null);
                if(backup==null)Thread.sleep(500);
            }
            assertEquals("private archive differs from original",OLD,backup);
            CountDownLatch read = new CountDownLatch(1);
            AtomicReference<String> after = new AtomicReference<>();
            runTestOnUiThread(() -> oldView.get().evaluateJavascript("localStorage.getItem('potduck.v1')", r -> {after.set(r);read.countDown();}));
            assertTrue(read.await(15,TimeUnit.SECONDS));
            assertEquals("old origin changed",JSONObject.quote(OLD),after.get());
        } finally {
            runTestOnUiThread(() -> {main.finish();if(oldView.get()!=null)oldView.get().destroy();});
        }
    }
}
