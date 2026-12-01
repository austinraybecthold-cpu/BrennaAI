# Seed Data & Fixture Strategy

**Rule:** All fixtures are labeled. Never present fixture data as live observation.

## Default Demo Tenant
- Synthetic property-services company (name: “PrairieLink Services”)
- Location hypothesis: Omaha-area owner-led firm
- Suppliers and partners are fictional

## OS1 — Business Immune System (Acceptance Seed)
Exactly five seeded issues:
1. Stale inquiry (detect)
2. Overdue task (detect)
3. Unassigned work (detect)
4. Invoice exception (detect)
5. Intentionally suppressed issue (must remain suppressed)

Also seed one stale-source record to test source-age handling.

## OS5 — Resolution Network
Three fictional organizations:
- Customer org
- Contractor org
- Insurer-like observer org

One restoration case that exercises invite → accept → milestone → claim → revoke → close.

## OS6 — Buying Cooperative
Three equivalent fictional supplier offers.  
Two opt-ins. One supplier decline path. Transparent reversal.  
No real money, escrow, or claimed discounts.

## Treasury
- Local Anvil chain
- One native USDC deployment
- Sample obligations via validated CSV
- Customer-controlled test Safe
- Wallet states that exercise available / reserved / frozen separation
- At least one depeg / delayed-settlement scenario

## Market
- Validated historical fixtures for BTC/ETH where live history is restricted
- Synthetic Congressional cluster explicitly labeled as non-commercial
- Empty-result cases must remain empty (no fabricated shocks/clusters)

## Naming Convention
- Fixture files: `fixture_<domain>_<description>.json` or `.csv`
- All fixture records carry `"_fixture": true` and a source label
- Tests assert on fixture labels so they cannot be mistaken for production data

## Runnable seed inputs

The JSON files under docs/fixtures are deterministic scenario inputs with an authoritative fixed fixture clock. Import through domain validators. Stamp inherited fixture labels onto persisted rows and UI exports. Keep fixture IDs stable and upsert transactionally within a dedicated demo tenant. Reset only that tenant through a guarded fixture command. The Treasury token is a six-decimal local fixture with zero real value. Market points are synthetic inspection samples. Supply a separate chronological dataset for walk-forward and holdout verification.
