# Duck Village privacy follow-up — not deployed

30 December 2026: public Play listing still says “Data can’t be deleted” and links to the 14 December Pot Duck policy. Version 122 is already submitted for 10% staged rollout; do not submit it again. This branch is for isolated QA only.

The new account-sheet button opens a fixed mail composer (or shows address/subject when unavailable). It sends nothing automatically and never includes the save, token or identity. The external HTML resource is a draft, not a published URL. Google permits a support email pathway, but actual fulfillment is required.

Before publication:
- Verify support inbox ownership and a real request workflow; confirm receipt and ownership without asking for passwords or OTPs. Verify Google-linked identity independently of email alone; verify any independent neighbour identity by an authenticated proof, never solely by public village code.
- Inventory Duck Village backup, neighbour town/friend/raid records, local archives, purchase receipts, logs and service-provider backups. Implement and test app-scoped removal, preventing resurrection from old signed-in clients. Never delete shared auth.users or other game data. Do not delete a player's data without their verified request.
- Retain only legally necessary anti-fraud/purchase records, document exact retention periods and backup expiry, and verify provider deletion obligations. Do not claim any deletion is finished until all scoped records are verified.
- Publish an accessible Duck Village-specific deletion page and update the privacy policy (Google auth, Supabase cloud backup, optional online neighbours, Google Play Billing, ads/UMP, patch hosting, local saves, retention and contact). Review Data safety declarations against actual SDK and data flow. Submit accurate deletion URL/form only once the pathway and fulfillment are operational.
- Verify signed upgrade, real device OAuth, purchase reconciliation and deletion/relink/restore on test accounts in isolated staging. No rollout expansion or new patch until the remaining release gates are met.
