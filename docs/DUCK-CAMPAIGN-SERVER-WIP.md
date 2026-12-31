# Duck Clans campaign server candidate (#99) — staging only

30 Dec 2026. Exact backend source located: `sunantongsan/wew-app`, branch
`duck-war-deploy`, commit `28bb1239b3c8d067fe042592d1d313833bd3b64c`.
The separate Duck Village default branch is not the Duck Clans raid service.
Do not deploy this candidate, merge it to the raid branch, or change Play
Promotional Content before the gates below. No existing game/server route is changed.

## Implemented and tested

- Internal SQLite submission/vote/moderation module for Invention and Base Cup
  using the **real** `RaidStore.player()` and game part validation. Takes the
  selected own saved troop design or built custom tower, or a read-only validated
  base snapshot. Never accepts client-provided snapshot, owner, timestamp, parts,
  ranks, votes, or prize amounts. Base snapshot strips account names, wallet,
  resources and visit keys. Existing player data stays intact.
- One immutable entry per linked account, event and kind (studio/forge/base);
  repeat submits return the existing entry even across devices. One vote per
  linked account per approved entry, no self-voting. Pending/rejected entries
  cannot be voted on; moderation is private to an injected staff authority.
  Server-configured dates are inclusive start/exclusive end, with server time.
  Base HQ bracket derives from stored HQ. Ranking preview is internal only and
  keeps ties unresolved until the owner approves the ranking/reward policy.
- Fail-closed: no configured event is enabled by default, no public route,
  no reward/claim or wallet write, no deployment. Proof is an injected
  synchronous lookup of a **server-verified** authenticated linked account
  (anonymous accounts rejected). For production the HTTP handler must derive
  the device ID from its bearer, verify the current account proof securely
  with the actual linked-account service and bind the device, not trust
  a claimed owner or a client-supplied boolean. Staff moderation must be
  independently authenticated. Test resolvers are synthetic and must never
  be installed as real proof providers.
- Tests run in temporary SQLite with exact raid service game engine using
  `node scripts/prepare-raid-engine.cjs`,
  `node tests/campaign-submissions.cjs`, and existing
  `node tests/assembly-v2.cjs`.
  Campaign test exercises actual server upload validation, current V2 slot
  480, legacy slots, starter HQ2 design, locked tower, spoofed owner, guest,
  multiple devices, duplicate votes, rejected entries, server date gates,
  immutable snapshots after a live design edit, restart persistence and
  unchanged unrelated data. Existing assembly test replayed 360 mixed-branch
  troops against real engine logic deterministically (2 stars in the fixture).
  This is **not** production end-to-end or device QA and gives no assurance
  about a real wallet or actual player account binding.

## Remaining before opening

1. The deployment router currently derives identity from a device-tied
   random bearer token (not Google account identity). Implement or connect
   secure, revocable device/account proofs, replay protection, staff
   authorization, and a controlled staging API. The current upload authority
   validates layout and parts/unlock structure but is not a complete
   server-authoritative inventory/spend ledger. Confirm ownership and actual
   unlock/transaction provenance before accepting prize-bearing entries.
   Define deliberate moderation and anti-abuse process, reporting, vote
   rate limits, consent, and snapshot rendering on real phones.
2. Golden Egg cannot use the current local cat-level result: in native71
   patch 207 (`a642f9f8b8472cd9e546892af4cec6b63f84c22c`),
   `catMenu()` calls `enterRaid(n)` and cat settlement writes
   `D.catStars` and `writeSave()` locally. Existing raid server replays
   only online base tickets, not the actual offline cat stages. Do not count
   an untrusted client star count or substitute bot PvP for the promised PvE.
   Need a server-generated cat-stage ticket (stage, account, army/unlocks,
   exact map/seed/engine revision, expiration), validated action log,
   deterministic server replay, unique settled victory and idempotent
   milestone claims. Test real cat battle parity before awards.
3. Confirm reward amounts, eligibility, tie policy, timestamps, and wallet
   adapter. Wallet credits must be atomic/idempotent on authoritative
   server-side ledger; no arbitrary local credit or duplicate claims.
4. Connect gated native71 and legacy game clients, localize, test real
   online account/guest/offline/concurrent/device/large battle behavior and
   existing saves. Owner approves real screenshots, six-store-locale
   promotional copy and new release dates. Submit at least four days
   ahead; preserve target four-day spacing. Do not duplicate New Year.

## 31 Dec 2026 — compatibility retest, not a release

Rebased this additive candidate onto exact raid branch head
`fd8e120ebd9ba9f2875a08d2af73854009a17b27` (artillery v2) and checked
native71 patch 216 `b3399ef843a6770ab4049ca774803088cf3d32ed`.
Patch 214 retired troop water movement, 215 fixes assembly load, and 216
changes bread artillery visuals. Contest entries must use a synced current
land/air design: the new staging-only gate rejects retired movement IDs
62/63/64/68/69 without changing a saved design or legacy battle. A legacy
player can update/sync the migrated design and enter. Tower parts are not
affected by the troop-only retirement. Base gallery snapshot now records
active (two highest level, ID tie-break) bread artillery and its validated
shell type using the current server helper; older surplus buildings remain
in the player's store. Current gallery rendering/consent and real online
account linkage remain unimplemented.

Both `node tests/campaign-submissions.cjs` and
`node tests/assembly-v2.cjs` passed on this exact server source.
The former tests an air kit, migrated land kit, rejection without changing
old water design, repeat retry, and actual synced v2 shell snapshot with
three legacy bread guns safely retained. The latter is an old protocol
regression (360 mixed-branch deterministic replay), **not** verification of
the currently land/air-only native game or performance on Android.
No deployment or wallet credit. Jan 5/9/13 targets are on hold: all live
readiness and artwork gates still apply; a new launch date must allow at
least four days in Play review, with four days between launches.
