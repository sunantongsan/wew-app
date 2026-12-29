# Assembly v2 QA server — do not move duck-war-deploy yet

Based on production health revision 6f9577086274adfe721dd71fa8dcffd9dd758033. No database migrations or live data writes. Changes extend the modern field engine only; old tickets and non-assembly clients retain the legacy five IDs and body-free plans.

The matching client QA branch is in sunantongsan/nova-striker. Assembly version 1 is required for expanded IDs or body-bearing plans. The server checks part and body unlocks, housing, and inherited fitness. It refuses a downgrade upload or unsupported replay once new formats are actually stored. V2 publishing is not enabled.

Run node scripts/prepare-raid-engine.cjs and node tests/assembly-v2.cjs using a temporary SQLite database. The test verifies invalid payload rejection, prior data preservation, restart and a full 360-person three-branch deterministic replay. Set ASSEMBLY_FIXTURE to an output path to exercise the exact ticket in the QA native71 client.

The original production deployment branch is unchanged. Await Android visual completion, cloud-save compatibility and coordinated staging validation before any production deploy.
