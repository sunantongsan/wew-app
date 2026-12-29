# Duck Village — Google Play Games on PC release gate

Status: NOT TESTED / NOT APPROVED FOR RELEASE. Branch qa/windows-optimized, initial source release/duck-village-potduck-118. Reconcile with the current published and pending Android branches before creating any release candidate. No production release, database, player account, store listing or current rollout was changed by this branch.

## Implementation
- Preserve package ID, upload/signing lineage and all save keys, account IDs, schemas, currency and purchase entitlement IDs. No destructive migration. Use isolated test accounts and copies of representative prior-version saves.
- Implement mouse equivalents for every gesture, drag and scroll zoom, context-appropriate keyboard shortcuts, back/Escape and focus; use Google Input SDK where required. Do not declare android.hardware.type.pc until raw mouse input is actually supported and tested.
- Preserve mobile orientation and touch behavior; adapt actual PC layout to window changes and common 16:9/16:10 displays, scalable text, 720p/1080p/1440p, full screen, alt-tab and focus loss; target stable 60 fps on supported systems. Verify merged manifest, native ABI support, SDK requirements and Play Console eligibility.
- Test PC environment detection, unsupported APIs and ads/purchase behavior using provider sandbox/test configurations (no real ad clicks or charges). Do not promise an ad fill or grant a reward when playback did not complete; verify once-only grants, cancel/fail/retry and purchase restoration.
- Verify mobile-to-PC and PC-to-mobile account/save continuity, offline recovery, conflicts, entitlement restoration, no duplication or loss. Block release if current save architecture cannot support this safely.

## Required QA
- City building, placement/rotation, camera drag and wheel zoom, bridge and island expansion, production/harvest, market sales, missions, neighbours, weather, offline progression, shop, rewarded x3.
- On actual Google Play Games on PC developer emulator or supported Windows test system, install a signed candidate, run the complete game and record device/version/build, measured frame timing, crash/ANR logs and every scenario result.
- Repeat core and monetization regression on representative older and newer supported Android devices, including upgrade from actual production version and new install.
- Use internal PC test track first; confirm applicable store form-factor options and official Optimized requirements, then submit only when all mandatory cases have passed and no mobile rollout is displaced. Google determines eligibility and the PC/Optimized indicator.

References: https://developer.android.com/games/playgames/pc-compatibility and https://developer.android.com/games/playgames/overview
