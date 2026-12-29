# Duck Clans alliance islands — staging backend (not live)

Base: existing Duck War VPS deployment branch, revision 6f9577086274adfe721dd71fa8dcffd9dd758033. This is a separate review branch. Do not merge into duck-war-deploy or main, which are production-connected. The process entry point does not enable islands. To test, instantiate RaidStore(file, {islands:true}) or serve({file, origins, port, islands:true}) with a NEW temporary SQLite file. Do not pass an actual player database.

## Delivered
- Additive, opt-in SQLite schema: independent island inventory, stock, request receipts, loans, matchmaking queue, frozen teams, war tickets and reward escrow. No rewrite of existing players, personal nest, member, mission, chat or raid tables by the island migration.
- Shared support trips by island level 1–15: 20/1, 40/2, 60/3, 80/4, 100/5, 120/6. Weighted housing, 30% reserve, one loan of each purpose, server-owned time/IDs, request replay protection, recall and verified casualty return. For updated modern PVP tickets with islandVersion=1, a loan is bound to the normal battle and personal nest troops are kept separate. Old clients retain old behavior.
- Real coral-island map 13, layout generated and collision-checked for each level with the actual Duck RTS field engine. The separate overview illustration in nova-striker draft PR #100 is not a replacement for its navigable terrain.
- Twice-weekly fixed UTC war rounds, queue in first 24 hours, equal 3–15 real-member rosters (current clan membership cap is still ten), equal attack quotas, HQ/level balance, one active war per clan. No player bots used for matching; an NPC garrison objective exists when island guard stock is empty. Roster frozen during battle round.
- War attacks use existing deterministic replay worker and actual combat, no client-provided scores. Per attack: buildings 40, HQ 30, towers 20, guards 10. Unique destroyed IDs, persist ticket/score, time and participation checks. Expired/abandoned tickets consume a daily attempt. War settlement does not modify regular raids, player honey, medals or the enemy's home.
- Rewards are durable escrow entitlements, not actual diamonds or items: 300/150/50 win/draw/loss; part for winner; optional frozen opponent blueprint for top scorer if an eligible blueprint exists. Delivery is deliberately disabled.

## Run
Node 24, existing server engine files. Prepare the legacy fixture engine with node scripts/prepare-raid-engine.cjs. Run:
- node --test tests/clan-island-vps.cjs
- node tests/vps-raids.cjs
- node tests/alliance-troops.cjs
- node tests/alliances.cjs
- node tests/clan-raids.cjs
- additional existing simulation tests.

The tests use synthetic local databases only, including an actual RTS replay and same-record replay, migration comparison, auth, old clients, restart, shared withdrawal and real support tickets.

## Must finish before production
1. Bind the new trusted inventory boundary to the actual training and honey economy. Existing RaidStore stores a client-reported base and honey, not authoritative trained army or diamond balance. Island APIs reject unverified troop/honey contributions; tests fund a separate synthetic inventory internally. No public endpoint grants that inventory. Do not weaken this just to make the UI appear functional.
2. Connect new claim receipts to the persistent authenticated gem, part, and blueprint delivery ledger. Use one atomic durable idempotent receipt for delivery; keep pending entitlements available until acknowledged. Do not simply add gems client-side from a repeated network result.
3. Wire nova-striker's native 53–70 and 71 client to the new API, loan display, modern combat support, war ticket/resume, separate war finish (no normal loot/medals), actual island map renderer, and reward states. Existing lab UI remains isolated. Ensure client's shared engine cap supports 120 small ally units when explicitly indicated by a new ticket. Test all locales and physical mobile performance.
4. Validate identity/account migration and multi-device save flow, large fights, rank/weapon ownership, and clan departure with a funded real inventory. Test two devices and all replay failure paths. Keep v1 membership/nest path enabled unchanged.
5. Verify backup procedure and restore on a separate synthetic/prepared staging database before the production migration. The feature is default off; there is no environment switch automatically starting it. Do not deploy or activate as part of this review branch.

No production database has been accessed or copied by this work. No production release, systemd service, sync branch, app manifest, or Google Play listing has been changed.

## Follow-up: verified allocation and wallet adapter
War tickets now reserve the selected army from trusted inventory in the same
transaction as issuing a ticket. Client-reported army counts cannot mint units.
Verified replay returns unused troops; invalid/expired replay returns the
reservation but not the attack attempt. Custom bonuses remain disabled while
ownership is unverified. Earlier staging tickets without a reservation flag
cannot mint refunds. The personal base and its army remain unchanged.
The account challenge and receipt tables are additive. Only an explicitly
injected wallet adapter can complete a challenge or deliver a durable financial
entitlement. Production entry point still supplies no wallet. User-supplied owner
IDs or reward amounts never reach the service-only RPC. A timeout after remote
wallet commit retries the same receipt; pending weapon parts/blueprints are not
credited locally. No production wallet credential, account mapping or SQL
migration is installed. The actual inventory sync and multi-device identity
migration remain release blockers.

## Additional review iteration — safe transfer boundary and recovery
- An internal verified-transfer adapter accepts only a durable upstream debit
  lookup with a stable receipt, authenticated account link and known standard
  troop or honey amount. The additive receipt table makes the credit atomic,
  globally unique and replay-safe after spending or restart. The route is
  deliberately NOT public. No real authority for the legacy local economy was
  added; there is no authorized production writer and no old-save import.
  Custom troop ownership remains unsupported at this funding boundary.
- Cancel/resolve a lost non-war request on the server, not just in localStorage:
  return its existing receipt or atomically tombstone the nonce so a delayed
  request cannot debit after cancellation. War tickets cannot be discarded.
- An injected test wallet now gets a single in-flight delivery worker (retry
  after ambiguous failure, no wallet in the production process). Receipt
  lookup / delivery stays server-authenticated. Reward equipment is still an
  entitlement/inbox and not an applied equipment change.
- Run `node --test tests/clan-island-vps.cjs`; 10 cases passed, including the
  isolated real HTTP wallet worker, transfer replay across restart, and
  cancellation race. Production enablement stays blocked on upstream economy,
  identity recovery on another device, real items, backup/restore and phones.
- A synthetic SQLite backup/restore rehearsal passes: pre-feature VACUUM INTO
  snapshot, separate migration, post-feature snapshot with pending loan and
  donation receipt, restart and retry, original snapshot restoration to a new
  file. All original player/nest/member/request rows remain byte-identical
  in these fixtures. This is not permission to restore a live database.
  A real backup verification with the maintainer's isolated environment,
  cutover/rollback plan preserving post-cutover user transactions, and native
  device tests must still precede any production change.

## Feature-off rollback regression (synthetic only)
A new test rehearses disabling islands in the same staged server binary on a temporary database, preserving post-cutover normal player writes, account-bound transfer and donation receipts, and pending reward escrow through re-enable. It separately opens a post-cutover backup. This is a candidate test, not evidence of a successful CI run or old binary compatibility. Do not restore a pre-cutover snapshot over newer player transactions. Live cutover, pending war/loan quiescence, old binary compatibility, real wallet and device gates remain unverified.


## Prior-binary and in-flight recovery evidence (2026-12-29)
- Isolated workflow 52486114300, job 162372411954, checked out b571736c016adc439983eea257d28d3bf86c83df and pinned previous revision 6f9577086274adfe721dd71fa8dcffd9dd758033. One quiescent synthetic old-binary regression passed; no active loans or war tickets were issued in that case. This is not live rollback authorization.
- New same-binary recovery regression exercises a reserved war ticket across restart, a submitted replay across restart and an independent pending-state backup, and duplicate settlement. CI run 52525259279 (job 162504614589), commit e9a64cc47266850fc4db9747699df362be602bee, passed both cases; the separate full staging workflow 52525259175 passed 12/12 and legacy regressions. Synthetic only, no old binary while a war is active. Do not switch to the old binary until in-flight wars, loans and replay jobs are safely quiesced; actual rollback gate and production wallet, account and inventory migration remain blocked.

- New candidate test: expire an abandoned reserved ticket through the maintenance path, restart before settlement, return the army and loan exactly once without returning daily quota or granting participation rewards; only after the war ends and no outstanding tickets or loans remain, reopen the synthetic database with the pinned old binary and verify a subsequent normal player write survives re-enable. CI result not yet established. This is not an operational cutover procedure and does not authorize production rollback.
