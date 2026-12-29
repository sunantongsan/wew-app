# Duck Village: City Builder — candidate 119 (6.0.1, game patch 173)

Do not merge, deploy, or submit until every release gate below is checked. The active Pot Duck listing remains version 117.

## Data preservation
- The actual archived Pot Duck 117 APK uses origin `https://appassets.androidplatform.net/` and key `potduck.v1`.
- Read-only WebView reads this precise key, retains an exact private archive, never clears or writes the old origin.
- The Duck Village save keeps its separate origin and key `duckVillage1`. Legacy gift = 300 coins + 100 gems once, with atomic save receipt. Settings shows the old level, stars, counts of pots and outfits. The original puzzle is being replaced, not carried over as playable content.
- Existing legacy users with historic paid purchases from earlier COCKRO releases must have an entitlement audit; do not assume they're covered by the Pot Duck local-save migration.
- Nine isolated migration logic checks passed. Browser UI tests and Android legacy-origin tests are required; emulator synthetic seed is not equivalent to a real in-place 117→119 upgrade. Verify a signed internal test release updating a real Pot Duck install without uninstalling.
- Retain API 24 support if the real build and WebView tests pass; explicitly resolve any old-device incompatibility before release.

## Release
- Generate bundled game assets with `python tools/build.py` before any build. Branch CI builds from source and creates unsigned release artifact only.
- Review emulator results on API 24, 28, 30, 34, 35 and 36, browser fixture QA, downstream screenshot assets and 12-language draft (`release/store-listing.json`).
- Test live ad consent, completion/cancellation/no-fill/timeout, test purchases and recovery using Play license testers (no real-money purchases); confirm 7 product IDs/prices, existing legacy product entitlements, refund/cancellation and persistence. Verify neighbour API in a non-production test environment and all quest milestones, including full progression. Never test by changing Duck Clans database or real player saves.
- Sign with existing Pot Duck **upload key**, compare certificate against signed 117 release, upload signed candidate into internal testing, run Play pre-launch report and full install/update flow. Do not use the repository test key for Play.
- Update title, text and graphics for en-US, th, ja-JP, ko-KR, zh-CN, zh-TW, es-419, pt-BR, ar, id, hi-IN, vi. Use the screenshots of the actual tested game and icon/feature artwork from game assets. Other languages can use English screenshots; UI supports only English and Thai.
- Update category, content rating, advertising, Play Billing products, Data safety and privacy policy (including neighbour town snapshot and anonymous ID), and publisher release notes. Review alongside the new binary; do not publish the new listing in advance of the game.
- Submit only after all of the above pass. Use managed/staged rollout, monitor crashes, ANRs and save or purchase issues. No production auto-deploy.

## AdMob production identity (verified 2026-12-29)
- AdMob console lists Pot Duck as Ready / ad serving enabled, linked to `com.sunantongsan.networkcokcro`. The production app ID `ca-app-pub-4585492700643566~3340769116` and rewarded unit `ca-app-pub-4585492700643566/6530873388` match `bundleRelease -PduckPlay=true`. Do not use the old banner or between-level unit in the new city builder unless explicitly requested. QA builds override with Google's sample IDs; no deliberate production ad views/clicks.
- Reward requests now expire after 10 seconds; late loads are cached, not automatically shown after the request expires. Consent is checked before a cached ad is shown. Native bridge exceptions must not award a simulated ad. Re-run Android build/fixture and web QA; verify test-device rewarded ads and consent on the signed internal track before submission.

## Play Console, 2026-12-29
- Signed 118 with retained COCKRO upload key matching old 117 certificate. Signed AAB accepted by Play Console in internal testing **draft** release 19. Review page shows 21 devices no longer supported relative to previous internal 106 (0 phones, 6 tablets, 1 TV, 14 automotive models) and missing obfuscation mapping warning. Do not publish even internal track unless compatibility is remedied or owner explicitly approves the warning. Verify against production 117 separately; do not assume this comparison is against 117.
- Console one-time products currently contains four historical COCKRO products and none of the seven village SKUs. See `release/billing-catalog.json` for current in-game prices/entitlements, not yet configured. Do not claim real purchases tested until Google license test succeeds; keep original products and entitlements intact.
- Automated run 52478495317 all three jobs successful. Additional simulations test each village SKU, duplicate receipts, cancellation and no-fill without real purchases.

## Compatibility follow-up (2026-12-29)
- Play Console verified all 21 dropped devices on draft 118 (6 tablets, 1 TV, 14 automotive) reported the missing required feature `android.hardware.screen.portrait`; 0 affected installs for the compared internal track. Do not publish 118.
- Candidate 119 removes the portrait lock, explicitly makes both screen orientation features optional, retains touchscreen requirements and minSdk 24, and handles screen resizing in place. No claim of TV remote support or automotive driving support; no TV/automotive launcher or distribution opt-in added.
- CI covers compact/large phones, landscape/portrait tablets, Thai/English HUD bounds, menu opening and unchanged save identity on resize, plus Android orientation filter and legacy migration fixture on six API levels.
- Verify Play device catalogue for signed 119 against both production 117 and internal 106; no loss of supported phone/tablet models or other unexpected compatibility loss. If any warning persists, diagnose genuine hardware/input requirements; do not bypass or silently publish. Verify real signed upgrade, ads and license-test purchases before production submission.

## Browser edition (separate QA artifact)
- `python tools/build.py --web` generates `release/web/index.html`, a self-contained game with browser save key `duckVillageBrowser1`. No native Google Play billing, AdMob, simulated purchase/ad rewards or production neighbour calls; native APK keeps its existing bridge and save key. Browser players earn gems through normal gameplay. No cross-device sync or public hosting yet.
- Web QA exercises Chromium, Firefox and WebKit on mobile/desktop sizes, persistence, no paid buttons or simulated rewards, no production requests, menus and zoom. Do not treat a local browser QA build as an already-published website.

## Owner-approved icon (2026-12-29)
- Owner explicitly approved the exact new image. Use `release/store-screenshots/approved-icon.png` (512x512; SHA256 8792724e7dc421cf9b7f0b27a5b47bd38bd83b58b9bfdf41ea87e6028886d4c9), unchanged for Play listing. Launcher density assets and adaptive icon are faithful size/framing conversions of the same image; no alternate artwork. No repeated icon approval needed. All other release gates remain required.

- CI run 52488140359: migration, gameplay simulation and five device viewports passed; the first tourist welcome dialog intercepted a menu click on a later viewport. Add a genuine Later action, test defer/reopen visitor, and schedule the next fixture tourist later for deterministic viewport checks. Re-run full QA; no test bypass or public deploy before success.

- CI run 52488649408 verified the tourist flow, then uncovered an unrelated unviewed first free ×3 tutorial in the artificial advanced fixture. Test the tutorial explicitly and mark prior tutorial state in the mid-game fixture; browser-only edition skips ad-specific tutorial prompts and removes ad-only shipping/reinforcement and offline-income choices. Re-run unchanged gameplay and viewport gates.
