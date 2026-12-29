package com.cockro.islandkingdom;

import android.os.SystemClock;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Rewarded videos and Google Play purchases for the game page (window.DuckStore).
 * A video only plays after the player taps its button, and the reward is given only when Google reports it as earned.
 * A purchase stays open with Google Play until the game has saved it and calls finish(), so a crash cannot lose it.
 */
public final class DuckStore implements PurchasesUpdatedListener {
    private static final String[] PRODUCTS = {
            "starter", "pass_7", "pass_30", "gems_1000", "gems_5500", "gems_12000", "gems_26000"};
    private static final long AD_LIFE_MS = 55 * 60 * 1000L;
    private static final long AD_WAIT_MS = 10000L;
    private final Handler adTimer = new Handler(Looper.getMainLooper());
    private final Runnable adTimeout = this::expireAdWait;

    private final MainActivity activity;
    private final WebView web;
    private final ConsentInformation consent;
    private final BillingClient billing;
    private RewardedAd ad;
    private long adLoadedAt;
    private boolean adsStarted, adsReady, loading, wanted, showing, pageReady, connecting, closed;

    DuckStore(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        consent = UserMessagingPlatform.getConsentInformation(activity);
        billing = BillingClient.newBuilder(activity).setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection().build();
        askConsent();
    }

    private void js(String call) {
        activity.runOnUiThread(() -> {
            if (!closed) web.evaluateJavascript(call, null);
        });
    }

    // ---------- called by the game ----------

    /** False in debug builds: the game then labels purchases as simulated and never opens a payment. */
    @JavascriptInterface public boolean live() { return !BuildConfig.DEBUG; }

    @JavascriptInterface public void ready() {
        activity.runOnUiThread(() -> {
            pageReady = true;
            if (live()) connect(() -> { prices(); restore(); });
        });
    }

    @JavascriptInterface public boolean privacyNeeded() {
        return consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    @JavascriptInterface public void privacy() {
        activity.runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
            ad = null;
            if (wanted) result("none");
            if (consent.canRequestAds()) { startAds(); load(); }
        }));
    }

    @JavascriptInterface public void reward() {
        activity.runOnUiThread(() -> {
            if (closed || showing || wanted) return;
            wanted = true;
            if (!consent.canRequestAds()) { ad = null; result("none"); askConsent(); return; }
            if (ad != null && SystemClock.elapsedRealtime() - adLoadedAt < AD_LIFE_MS) { show(); return; }
            ad = null;
            adTimer.removeCallbacks(adTimeout);
            adTimer.postDelayed(adTimeout, AD_WAIT_MS);
            startAds();
            load();
        });
    }

    @JavascriptInterface public void buy(String id) {
        activity.runOnUiThread(() -> {
            if (!live() || closed) return;
            connect(() -> query(Collections.singletonList(id), list -> {
                if (list.isEmpty()) { js("onStoreMessage('error')"); return; }
                BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(list.get(0)).build();
                activity.runOnUiThread(() -> billing.launchBillingFlow(activity, BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(item)).build()));
            }));
        });
    }

    /** The game has saved this purchase: use it up so it can be bought again. */
    @JavascriptInterface public void finish(String token) {
        activity.runOnUiThread(() -> connect(() -> billing.consumeAsync(
                ConsumeParams.newBuilder().setPurchaseToken(token).build(), (r, t) -> { })));
    }

    // ---------- videos ----------

    private void askConsent() {
        // Shows a form only where the law asks for one (for example the EU and the UK).
        consent.requestConsentInfoUpdate(activity, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, error -> startAds()),
                error -> startAds());
        startAds();
    }

    private void startAds() {
        if (adsStarted || closed || !consent.canRequestAds()) return;
        adsStarted = true;
        new Thread(() -> MobileAds.initialize(activity, status -> activity.runOnUiThread(() -> { adsReady = true; load(); }))).start();
    }

    private void load() {
        if (closed || !adsReady || loading || ad != null || !consent.canRequestAds()) return;
        loading = true;
        RewardedAd.load(activity, BuildConfig.REWARD_UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd loaded) {
                loading = false;
                if (closed || !consent.canRequestAds()) { if (wanted) result("none"); return; }
                ad = loaded;
                adLoadedAt = SystemClock.elapsedRealtime();
                if (wanted) show();
            }

            @Override public void onAdFailedToLoad(LoadAdError error) {
                loading = false;
                if (wanted) result("none");
            }
        });
    }

    private void show() {
        if (closed || !wanted || showing || ad == null || !consent.canRequestAds()) { if (wanted) result("none"); return; }
        adTimer.removeCallbacks(adTimeout);
        RewardedAd video = ad;
        ad = null;
        wanted = false;
        showing = true;
        final boolean[] earned = {false};
        video.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() {
                showing = false;
                result(earned[0] ? "earned" : "closed");
                load();
            }

            @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                showing = false;
                result("none");
                load();
            }
        });
        video.show(activity, item -> earned[0] = true);
    }

    private void expireAdWait() { if (wanted && !showing) result("none"); }

    private void result(String kind) {
        adTimer.removeCallbacks(adTimeout);
        wanted = false;
        js("onAdResult('" + kind + "')");
    }

    // ---------- purchases ----------

    private void connect(Runnable next) {
        if (closed) return;
        if (billing.isReady()) { next.run(); return; }
        if (connecting) return;
        connecting = true;
        billing.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                connecting = false;
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) activity.runOnUiThread(next);
            }

            @Override public void onBillingServiceDisconnected() { connecting = false; }
        });
    }

    private interface Found { void accept(List<ProductDetails> list); }

    private void query(List<String> ids, Found found) {
        List<QueryProductDetailsParams.Product> items = new ArrayList<>();
        for (String id : ids) items.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(items).build(),
                (r, details) -> found.accept(details.getProductDetailsList()));
    }

    private void prices() {
        List<String> ids = new ArrayList<>();
        Collections.addAll(ids, PRODUCTS);
        query(ids, list -> {
            JSONObject out = new JSONObject();
            try {
                for (ProductDetails p : list) {
                    ProductDetails.OneTimePurchaseOfferDetails offer = p.getOneTimePurchaseOfferDetails();
                    if (offer != null) out.put(p.getProductId(), offer.getFormattedPrice());
                }
            } catch (JSONException ignored) { }
            js("onPrices(" + out + ")");
        });
    }

    private void restore() {
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP).build(), (r, list) -> {
            for (Purchase p : list) deliver(p);
        });
    }

    private void deliver(Purchase p) {
        if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) { js("onStoreMessage('pending')"); return; }
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED || p.getProducts().isEmpty()) return;
        js("onPurchase(" + JSONObject.quote(p.getProducts().get(0)) + "," + JSONObject.quote(p.getPurchaseToken()) + ")");
    }

    @Override public void onPurchasesUpdated(BillingResult r, List<Purchase> list) {
        if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null) {
            for (Purchase p : list) deliver(p);
        } else {
            js("onStoreMessage('" + (r.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED
                    ? "cancel" : "error") + "')");
        }
    }

    void resume() {
        if (pageReady && live()) connect(this::restore);
    }

    void destroy() {
        closed = true;
        adTimer.removeCallbacksAndMessages(null);
        billing.endConnection();
    }
}
