package com.cockro.islandkingdom;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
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
    private DuckStore store;
    private LegacyPotDuck legacy;
    private static final int HEADER_BYTES = 4096;
    private static final Object PATCH_LOCK = new Object();
    private View welcome;
    private TextView status, amount;
    private ProgressBar progress;
    private boolean checking, entered;
    private volatile int currentVersion;
    private long lastCheck = 0;
    private String pendingToast = null;
    private String pendingAuthCode;
    private boolean gamePageReady;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        captureAuth(getIntent());
        getWindow().setStatusBarColor(Color.rgb(29, 95, 147));
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setUserAgentString(s.getUserAgentString() + " IslandSafeViewport");
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        store = new DuckStore(this, web);
        web.addJavascriptInterface(store, "DuckStore");
        web.addJavascriptInterface(new AccountBridge(), "DuckAccount");
        web.setBackgroundColor(Color.rgb(43, 143, 214));
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest req) {
                return true; // Never expose the native bridges to a remote page.
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                if (entered) { welcome.setVisibility(View.GONE); gamePageReady = true; deliverAuth(); }
                if (entered && legacy != null) legacy.deliver(web);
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
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        welcome = getLayoutInflater().inflate(R.layout.island_welcome, root, false);
        root.addView(welcome);
        status = welcome.findViewById(R.id.welcome_status);
        amount = welcome.findViewById(R.id.welcome_amount);
        progress = welcome.findViewById(R.id.welcome_progress);
        welcome.findViewById(R.id.welcome_play).setOnClickListener(v -> enterGame());
        View title = welcome.findViewById(R.id.welcome_title);
        View footer = welcome.findViewById(R.id.welcome_footer);
        int top = title.getPaddingTop(), bottom = footer.getPaddingBottom();
        root.setBackgroundColor(Color.rgb(22, 79, 84));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = insets.getSystemWindowInsetLeft(), right = insets.getSystemWindowInsetRight();
            int upper = insets.getSystemWindowInsetTop(), lower = insets.getSystemWindowInsetBottom();
            FrameLayout.LayoutParams bounds = (FrameLayout.LayoutParams) web.getLayoutParams();
            if (bounds.leftMargin != left || bounds.rightMargin != right ||
                    bounds.topMargin != upper || bounds.bottomMargin != lower) {
                bounds.setMargins(left, upper, right, lower);
                web.setLayoutParams(bounds);
            }
            title.setPadding(0, top + insets.getSystemWindowInsetTop(), 0, 0);
            footer.setPadding(footer.getPaddingLeft(), footer.getPaddingTop(), footer.getPaddingRight(),
                    bottom + insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        legacy = new LegacyPotDuck(this);
        legacy.read(() -> { if (entered && !isDestroyed()) legacy.deliver(web); });
        checkPatch();
    }

    @Override protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureAuth(intent);
        deliverAuth();
    }

    private void captureAuth(android.content.Intent intent) {
        android.net.Uri u = intent == null ? null : intent.getData();
        if (u == null || !"duckvillage".equals(u.getScheme()) || !"auth".equals(u.getHost()) || !"/callback".equals(u.getPath())) return;
        String code = u.getQueryParameter("code");
        if (code != null && code.matches("[A-Za-z0-9._~-]{1,512}")) pendingAuthCode = code;
    }

    private void deliverAuth() {
        if (!gamePageReady || pendingAuthCode == null || web == null) return;
        String code = pendingAuthCode;
        pendingAuthCode = null;
        web.evaluateJavascript("typeof dvReceiveCode==='function'&&dvReceiveCode(" + org.json.JSONObject.quote(code) + ")", null);
    }

    public final class AccountBridge {
        // Fixed support destination; never put auth tokens or save contents into the email.
        @android.webkit.JavascriptInterface public void requestDeletion() {
            runOnUiThread(() -> {
                if (isDestroyed() || !entered) return;
                android.net.Uri uri = android.net.Uri.parse("mailto:cockro22admin@gmail.com?subject=Duck%20Village%20account%20deletion");
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_SENDTO, uri));
                } catch (android.content.ActivityNotFoundException ignored) {
                    // The account sheet already displays the address and subject for manual requests.
                }
            });
        }
        @android.webkit.JavascriptInterface public void reloadGame() { runOnUiThread(() -> { if (!isDestroyed() && entered) loadBest(); }); }
        @android.webkit.JavascriptInterface public void begin(String challenge) {
            if (challenge == null || !challenge.matches("[A-Za-z0-9_-]{43}")) return;
            android.net.Uri url = android.net.Uri.parse("https://uzinxxeadejmzxqmqqtx.supabase.co/auth/v1/authorize").buildUpon()
                .appendQueryParameter("provider", "google")
                .appendQueryParameter("redirect_to", "duckvillage://auth/callback")
                .appendQueryParameter("code_challenge", challenge)
                .appendQueryParameter("code_challenge_method", "s256")
                .build();
            runOnUiThread(() -> {
                try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, url)); }
                catch (android.content.ActivityNotFoundException e) { web.evaluateJavascript("typeof dvAccountError==='function'&&dvAccountError()", null); }
            });
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        store.resume();
        if (System.currentTimeMillis() - lastCheck > CHECK_EVERY_MS) checkPatch();
    }

    @Override
    protected void onDestroy() {
        store.destroy();
        if (legacy != null) legacy.destroy();
        web.destroy();
        super.onDestroy();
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
        gamePageReady = false;
        web.loadDataWithBaseURL(BASE_URL, html, "text/html", "utf-8", null);
    }

    private void enterGame() {
        if (entered || isFinishing() || isDestroyed()) return;
        entered = true;
        welcome.findViewById(R.id.welcome_play).setVisibility(View.INVISIBLE);
        status.setText(R.string.open_game);
        amount.setText("");
        progress.setIndeterminate(true);
        loadBest();
    }

    private void checkPatch() {
        if (checking) return;
        checking = true;
        final boolean startup = !entered;
        lastCheck = System.currentTimeMillis();
        new Thread(() -> {
            int installed = 0;
            try {
                int minimum = appVersion();
                int local;
                try (InputStream asset = getAssets().open("index.html")) {
                    local = version(new String(readHeader(asset), UTF8));
                }
                local = Math.max(local, cachedVersion(minimum));
                installed = downloadNewer(local, minimum);
            } catch (Exception ignored) {
                // Use the bundled game or the last complete, compatible patch offline.
            }
            final int updated = installed;
            runOnUiThread(() -> {
                checking = false;
                if (isFinishing() || isDestroyed()) return;
                if (startup) {
                    // Play now may already have opened the island. A late download is ready next launch.
                    if (!entered) enterGame();
                } else if (updated > currentVersion) {
                    web.evaluateJavascript("typeof save==='function'&&save()", saved -> {
                        if (isFinishing() || isDestroyed()) return;
                        pendingToast = getString(R.string.updated, updated);
                        loadBest();
                    });
                }
            });
        }, "island-patch").start();
    }

    private int cachedVersion(int minimum) {
        try (InputStream in = new FileInputStream(patchFile())) {
            String header = new String(readHeader(in), UTF8);
            return appMin(header) <= minimum ? version(header) : 0;
        } catch (Exception e) { return 0; }
    }

    private static byte[] readHeader(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream(HEADER_BYTES);
        byte[] buf = new byte[HEADER_BYTES];
        while (out.size() < HEADER_BYTES) {
            int n = in.read(buf, 0, HEADER_BYTES - out.size());
            if (n < 0) break;
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private void showDownload(long received, long total) {
        runOnUiThread(() -> {
            if (entered || isFinishing() || isDestroyed()) return;
            status.setText(R.string.download_patch);
            progress.setIndeterminate(total <= 0);
            if (total > 0) {
                int percent = (int)Math.min(100, 100 * received / total);
                progress.setProgress(percent);
                amount.setText(percent + "%");
            } else {
                amount.setText((received / 1024) + " KB");
            }
        });
    }

    private int downloadNewer(int local, int minimum) throws Exception {
        HttpURLConnection connection = (HttpURLConnection)new URL(PATCH_URL + "?t=" + lastCheck).openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(15000);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept-Encoding", "identity");
        File tmp = null;
        try {
            if (connection.getResponseCode() != 200) return 0;
            try (InputStream in = connection.getInputStream()) {
                byte[] header = readHeader(in);
                String meta = new String(header, UTF8);
                int next = version(meta);
                if (next <= local || appMin(meta) > minimum) return 0;
                long total = connection.getContentLengthLong(), received = header.length;
                tmp = File.createTempFile("island-patch-", ".tmp", getFilesDir());
                showDownload(received, total);
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(header);
                    long lastPaint = android.os.SystemClock.elapsedRealtime();
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        received += n;
                        long time = android.os.SystemClock.elapsedRealtime();
                        if (time - lastPaint >= 120) {
                            showDownload(received, total);
                            lastPaint = time;
                        }
                    }
                }
                if (total > 0 && received != total) return 0;
                String complete = readFile(tmp);
                if (complete == null || !complete.trim().endsWith("</html>")) return 0;
                synchronized (PATCH_LOCK) {
                    if (cachedVersion(minimum) >= next || !tmp.renameTo(patchFile())) return 0;
                }
                showDownload(received, total);
                return next;
            }
        } finally {
            if (tmp != null && tmp.exists()) tmp.delete();
            connection.disconnect();
        }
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
            return "<html><body>" + getString(R.string.load_failed) + "</body></html>";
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

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }
}
