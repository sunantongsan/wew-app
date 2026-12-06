package com.cockro.islandkingdom;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ระบบแพตช์: ตัวเกมทั้งหมดอยู่ใน index.html ไฟล์เดียว
 * ตอนเปิดแอป จะเช็กไฟล์ล่าสุดบน GitHub (branch main) ถ้า game-version ใหม่กว่า
 * และ app-min ไม่เกินเวอร์ชันแอปนี้ จะดาวน์โหลดเก็บไว้แล้วโหลดเกมใหม่ทันที
 * ถ้าไม่มีเน็ต จะใช้แพตช์ล่าสุดที่เคยโหลดไว้ หรือไฟล์ที่ติดมากับ APK
 */
public class MainActivity extends Activity {
    private static final String PATCH_URL =
            "https://raw.githubusercontent.com/sunantongsan/wew-app/main/app/src/main/assets/index.html";
    private static final String BASE_URL = "https://island.game/";
    private static final long CHECK_EVERY_MS = 10 * 60 * 1000L;
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private WebView web;
    private int currentVersion = 0;
    private long lastCheck = 0;
    private String pendingToast = null;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(29, 95, 147));
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.setBackgroundColor(Color.rgb(43, 143, 214));
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                // Tell the game when this app was first installed, so players of the earlier game on this listing get the pioneer gift.
                try {
                    long first = getPackageManager().getPackageInfo(getPackageName(), 0).firstInstallTime;
                    view.evaluateJavascript("typeof onInstallInfo==='function'&&onInstallInfo(" + first + ")", null);
                } catch (Exception ignored) { }
                if (pendingToast != null) {
                    view.evaluateJavascript("typeof toast==='function'&&toast('" + pendingToast + "',2500)", null);
                    pendingToast = null;
                }
            }
        });
        setContentView(web);
        loadBest();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (System.currentTimeMillis() - lastCheck > CHECK_EVERY_MS) checkPatch();
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("typeof save==='function'&&save()", null);
        super.onPause();
    }

    private File patchFile() { return new File(getFilesDir(), "patch-game.html"); }

    private void loadBest() {
        String html = readAsset();
        int v = version(html);
        String patched = readFile(patchFile());
        if (patched != null && version(patched) > v && appMin(patched) <= appVersion()) {
            html = patched;
            v = version(patched);
        }
        currentVersion = v;
        web.loadDataWithBaseURL(BASE_URL, html, "text/html", "utf-8", null);
    }

    private void checkPatch() {
        lastCheck = System.currentTimeMillis();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String html = download(PATCH_URL + "?t=" + System.currentTimeMillis());
                    if (html == null || !html.contains("</html>")) return;
                    final int v = version(html);
                    if (v <= currentVersion || appMin(html) > appVersion()) return;
                    File tmp = new File(getFilesDir(), "patch-game.tmp");
                    FileOutputStream out = new FileOutputStream(tmp);
                    out.write(html.getBytes(UTF8));
                    out.close();
                    if (!tmp.renameTo(patchFile())) return;
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            web.evaluateJavascript("typeof save==='function'&&save()", null);
                            pendingToast = "🔄 อัปเดตเกมเป็นเวอร์ชัน " + v + " แล้ว";
                            loadBest();
                        }
                    });
                } catch (Exception ignored) {
                }
            }
        }).start();
    }

    private static int meta(String html, String name) {
        if (html == null) return 0;
        Matcher m = Pattern.compile("<meta name=\"" + name + "\" content=\"(\\d+)\"").matcher(html);
        return m.find() ? Integer.parseInt(m.group(1)) : 0;
    }

    private static int version(String html) { return meta(html, "game-version"); }

    private static int appMin(String html) { return meta(html, "app-min"); }

    private int appVersion() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            return p.versionCode;
        } catch (Exception e) {
            return 1;
        }
    }

    private String readAsset() {
        try {
            return new String(readAll(getAssets().open("index.html")), UTF8);
        } catch (Exception e) {
            return "<html><body>โหลดเกมไม่สำเร็จ</body></html>";
        }
    }

    private static String readFile(File f) {
        if (!f.exists()) return null;
        try {
            return new String(readAll(new FileInputStream(f)), UTF8);
        } catch (Exception e) {
            return null;
        }
    }

    private static String download(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) return null;
            return new String(readAll(c.getInputStream()), UTF8);
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }
}
