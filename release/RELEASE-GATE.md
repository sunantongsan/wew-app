# Duck Village: City Builder — candidate 118 (game patch 173)

Do not merge, deploy, or submit until every release gate below is checked. The active Pot Duck listing remains version 117.

## Data preservation
- The actual archived Pot Duck 117 APK uses origin `https://appassets.androidplatform.net/` and key `potduck.v1`.
- Read-only WebView reads this precise key, retains an exact private archive, never clears or writes the old origin.
- The Duck Village save keeps its separate origin and key `duckVillage1`. Legacy gift = 300 coins + 100 gems once, with atomic save receipt. Settings shows the old level, stars, counts of pots and outfits. The original puzzle is being replaced, not carried over as playable content.
- Existing legacy users with historic paid purchases from earlier COCKRO releases must have an entitlement audit; do not assume they're covered by the Pot Duck local-save migration.
- Nine isolated migration logic checks passed. Browser UI tests and Android legacy-origin tests are required; emulator synthetic seed is not equivalent to a real in-place 117→118 upgrade. Verify a signed internal test release updating a real Pot Duck install without uninstalling.
- Retain API 24 support if the real build and WebView tests pass; explicitly resolve any old-device incompatibility before release.

## Release
- Generate bundled game assets with `python tools/build.py` before any build. Branch CI builds from source and creates unsigned release artifact only.
- Review emulator results on API 24 and 34, browser fixture QA, downstream screenshot assets and 12-language draft (`release/store-listing.json`).
- Test live ad consent, completion/cancellation/no-fill/timeout, test purchases and recovery using Play license testers (no real-money purchases); confirm 7 product IDs/prices, existing legacy product entitlements, refund/cancellation and persistence. Verify neighbour API in a non-production test environment and all quest milestones, including full progression. Never test by changing Duck Clans database or real player saves.
- Sign with existing Pot Duck **upload key**, compare certificate against signed 117 release, upload signed candidate into internal testing, run Play pre-launch report and full install/update flow. Do not use the repository test key for Play.
- Update title, text and graphics for en-US, th, ja-JP, ko-KR, zh-CN, zh-TW, es-419, pt-BR, ar, id, hi-IN, vi. Use the screenshots of the actual tested game and icon/feature artwork from game assets. Other languages can use English screenshots; UI supports only English and Thai.
- Update category, content rating, advertising, Play Billing products, Data safety and privacy policy (including neighbour town snapshot and anonymous ID), and publisher release notes. Review alongside the new binary; do not publish the new listing in advance of the game.
- Submit only after all of the above pass. Use managed/staged rollout, monitor crashes, ANRs and save or purchase issues. No production auto-deploy.
