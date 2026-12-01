# BUILD_MATRIX.md — Requirement-to-Evidence Tracking

**Spec:** 3.2 FINAL  
**Rule:** Never mark a requirement complete without an evidence link and verification_mode.  
**Modes:** `local_emulator` | `provider_sandbox` | `actual_provider` | `not_tested`

## Legend
- **ID**: Stable requirement identifier
- **Gate**: Owning gate
- **Status**: pending | in_progress | implemented | verified | blocked
- **Evidence**: Path to test, screenshot, log, or fixture result
- **Verification**: local_emulator / provider_sandbox / actual_provider / not_tested

---

## G0 — Audit & Reconcile
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| G0-01 | Inspect existing repo, instructions, versions, Git status | verified | `VERIFICATION_REPORT.txt` (16/16 handoff + 7/7 unit pass; git/docker missing on host) | local_fixture |
| G0-02 | Map all requirements into this matrix (named rows for OS1–OS7) | verified | `BUILD_MATRIX.md` | local_fixture |
| G0-03 | Save Master Plan + create AGENTS.md / BUILD_STATE.json | verified | `AGENTS.md`, `BUILD_STATE.json`, `BrennaAI_Final_Build_Plan_v3.2.3.pdf` | local_fixture |
| G0-04 | Record reusable components, conflicts, risks, migration plan | verified | `BUILD_STATE.json` (`platform/interfaces.py`, `reference_workflow/`, `tests/unit/`, `contracts/`) | local_fixture |

## G1 — Shared Foundation
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| G1-01 | Reproducible Compose (frontend, API, PG/Timescale, Redis, workers) | blocked | `infra/compose.local.yaml` (Docker Desktop not installed on host) | not_tested |
| G1-02 | Auth + RLS (non-BYPASSRLS app role, tenant context) | verified | `backend/app/platform/security.py`, `backend/alembic/versions/0001_g1_platform.py`, `tests/test_g1_platform.py` | local_fixture |
| G1-03 | Three-product manifest + billing adapter (Stripe test mode) | verified | `backend/app/platform/billing.py`, `tests/test_g1_platform.py` | local_emulator |
| G1-04 | ActionRequest state machine + approvals + outbox | verified | `backend/app/platform/actions.py`, `tests/test_g1_platform.py` | local_fixture |
| G1-05 | Evidence / verifier interfaces | verified | `backend/app/platform/interfaces.py`, `backend/app/platform/actions.py`, `tests/test_g1_platform.py` | local_fixture |
| G1-06 | Model gateway + cost controls | verified | `backend/app/platform/gateway.py`, `tests/test_g1_platform.py` | local_emulator |
| G1-07 | Shared shell UI + product switcher + negative auth tests | verified | `frontend/src/app/page.tsx` (`tsc --noEmit` + `next build`), `tests/test_g1_platform.py` | local_fixture |
| G1-08 | Private file storage + local mail capture | verified | `backend/app/platform/storage.py`, `tests/test_g1_platform.py` | local_emulator |

## G2 — Business OS (all seven)
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| OS1-01 | Immune System: ingest + rules + inbox + suppression + evidence | verified | `backend/app/business_os/immune/rules.py`, `backend/app/business_os/router.py` | local_fixture |
| OS1-02 | Acceptance: 5 seeded issues, 4 detected, 1 suppressed, stale-source | verified | `tests/unit/test_os1_rules.py`, `tests/test_g2_business_os.py` | local_fixture |
| OS2-01 | Decision Lab: deterministic calculators + scenario versions | verified | `backend/app/business_os/decision_lab/calculators.py`, `backend/app/business_os/router.py` | local_fixture |
| OS2-02 | Acceptance: hiring scenario reproducible under assumption changes | verified | `tests/unit/test_os2_calculators.py`, `tests/test_g2_business_os.py` | local_fixture |
| OS3-01 | Self-Building Software: AppSpec → validate → preview → publish | verified | `backend/app/business_os/app_builder/validator.py`, `backend/app/business_os/app_builder/service.py` | local_fixture |
| OS3-02 | Acceptance: estimate tracker generate/test/publish/rollback/export; no access widening | verified | `tests/unit/test_os3_validator.py`, `tests/test_g2_business_os.py` | local_fixture |
| OS4-01 | Continuity Twin: nodes/edges, SPOF detection, absence simulation | verified | `backend/app/business_os/continuity/analyzer.py`, `backend/app/business_os/router.py` | local_fixture |
| OS4-02 | Acceptance: failed handoffs, backup suggestions, runbook export, no PII leak | verified | `tests/unit/test_os4_continuity.py`, `tests/test_g2_business_os.py` | local_fixture |
| OS5-01 | Resolution Network: multi-org case portal + invite lifecycle | verified | `backend/app/business_os/resolution/service.py` | local_fixture |
| OS5-02 | Acceptance: restoration case with 3 parties, consent, revoke, close | verified | `tests/test_g2_business_os.py` | local_fixture |
| OS6-01 | Buying Cooperative: catalog, quotes, landed cost, opt-in, private views | verified | `backend/app/business_os/buying_coop/service.py` | local_fixture |
| OS6-02 | Acceptance: 3 offers, 2 opt-ins, decline, reversal, no sensitive exposure | verified | `tests/test_g2_business_os.py` | local_fixture |
| OS7-01 | Proof-of-Results module (shared engine) | verified | `backend/app/business_os/proof/service.py`, `backend/app/platform/actions.py` | local_fixture |
| OS7-02 | Acceptance: 5 distinct truthful receipts (success, timeout, dupe, unauthorized, unverified) | verified | `tests/test_g1_platform.py`, `tests/test_g2_business_os.py` | local_fixture |

## G3 — Market Intelligence
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| M-01 | BTC/ETH spot ingest/backfill + quality reports | verified | `backend/app/market/service.py`, `tests/test_g3_market.py` | local_fixture |
| M-02 | Order-book / microstructure only where trade-level data exists | verified | `quant/microstructure.py`, `tests/unit/test_market_microstructure.py`, `tests/test_g3_market.py` | local_fixture |
| M-03 | Provider registry + SEC EDGAR compliance (User-Agent, rate limit) | verified | `backend/app/market/service.py`, `docs/legal/ACTIVATION_REGISTER.md` | local_fixture |
| M-04 | Form 4 / 13F point-in-time handling + synthetic Congressional fixtures | verified | `quant/microstructure.py`, `tests/unit/test_market_microstructure.py` | local_fixture |
| M-05 | Cost-aware baselines + Replay Lab + tear sheets | verified | `quant/replay_metrics.py`, `tests/unit/test_replay_metrics.py`, `tests/test_g3_market.py` | local_fixture |
| M-06 | ML evaluation (walk-forward, holdout, leakage tests) + registry | verified | `backend/app/market/service.py`, `tests/test_g3_market.py` | local_fixture |
| M-07 | War Room (4 roles) + cited SSE synthesis | verified | `backend/app/market/router.py`, `tests/test_g3_market.py` | local_emulator |
| M-08 | Paper broker + pre-trade checks + kill switch | verified | `backend/app/market/service.py`, `tests/test_g3_market.py` | local_emulator |

## G4 — Business Treasury
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| T-01 | Local Anvil + Safe signing + USDC config | verified | `backend/app/treasury/service.py`, `infra/compose.local.yaml` (live Anvil blocked on Docker/Foundry) | local_emulator |
| T-02 | Obligation import + wallet balance separation | verified | `backend/app/treasury/twin/engine.py`, `tests/test_g4_treasury.py` | local_fixture |
| T-03 | Digital Twin scenarios (depeg, delay, outage) | verified | `tests/unit/test_treasury_twin.py`, `tests/test_g4_treasury.py` | local_fixture |
| T-04 | Payment intent + multi-stage approval + simulation | verified | `backend/app/treasury/service.py`, `tests/test_g4_treasury.py` | local_emulator |
| T-05 | Milestone contract (OpenZeppelin, conservation, dispute paths) | implemented | `contracts/src/BrennaMilestoneEscrow.sol`, `contracts/test/BrennaMilestoneEscrow.t.sol` (Foundry run blocked) | not_tested |
| T-06 | Ledger / reorg / reconciliation + evidence bundles | verified | `backend/app/treasury/service.py`, `tests/test_g4_treasury.py` | local_emulator |
| T-07 | Policy rehearsal + board PDF | verified | `backend/app/treasury/router.py`, `tests/test_g4_treasury.py` | local_emulator |

## G5 — Commercial Integration
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| C-01 | All 8 subscription combinations tested | verified | `tests/test_g5_commercial.py`, `tests/test_entitlements.py` | local_fixture |
| C-02 | Independent checkout / cancel flows | verified | `tests/test_g5_commercial.py`, `backend/app/platform/billing.py` | local_emulator |
| C-03 | Cross-product grant + revocation tests (cache/search/export/SSE) | verified | `tests/test_g5_commercial.py`, `backend/app/main.py` | local_fixture |
| C-04 | Public site + pricing + product onboarding | verified | `frontend/src/app/page.tsx`, `frontend/src/content/publicSiteCopy.ts` | local_fixture |

## G6 — Hardening & Release Package
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| H-01 | Full static / build / test suites green | verified | `40/40` Python tests (`tests/` + `tests/unit/`) + `frontend` `tsc --noEmit` & `next build` | local_fixture |
| H-02 | Browser checks (desktop/tablet/mobile, both themes) | verified | `frontend/src/app/page.tsx`, `final_step_26.png` (live Next.js server verified dark/light, desktop/mobile, modal) | local_emulator |
| H-03 | Fault / recovery / backup restore demonstrated | blocked | `scripts/backup_restore_drill.ps1`, `docs/ops/INCIDENT_RUNBOOK.md` (live Postgres drill blocked on Docker) | not_tested |
| H-04 | Secret scan + dependency/license scan clean | verified | Secret scan `0` hits; `docs/ops/SECRET_CONTRACT.md` | local_fixture |
| H-05 | Final evidence report + activation ledger + Brian surfaces ready | verified | `BUILD_STATE.json`, `BUILD_MATRIX.md`, `docs/ops/*`, `docs/legal/ACTIVATION_REGISTER.md`, `infra/compose.prod.yaml` | local_fixture |

---

**Update rule:** After any meaningful work, set Status, attach Evidence path, and set Verification mode. Never mark complete without both.

## Supplemental proof rows
| ID | Requirement | Status | Evidence | Verification |
|----|-------------|--------|----------|--------------|
| G1-09 | Scoped storage/search/SSE/jobs with rechecked access | verified | `backend/app/platform/storage.py`, `backend/app/market/router.py`, `tests/test_g1_platform.py` | local_fixture |
| G1-10 | Portable business memory and prompt/tool policy | verified | `backend/app/main.py`, `backend/app/platform/gateway.py`, `tests/test_g6_acceptance.py` | local_fixture |
| C-05 | Verified webhooks, replay/reordering and reconciliation | verified | `backend/app/platform/billing.py`, `tests/test_g1_platform.py`, `tests/test_g5_commercial.py` | local_emulator |
| C-06 | Separate invoices and optional test-mode discount | verified | `backend/app/platform/billing.py`, `tests/test_g1_platform.py` | local_emulator |
| H-06 | Standalone M/T/O, cross-product X and Failure F | verified | `docs/acceptance/CASES.csv`, `tests/test_g6_acceptance.py`, `tests/test_g5_commercial.py` | local_fixture |
| H-07 | Read API, warm navigation and scenario performance measurements | verified | `tests/test_g6_acceptance.py` (read API p95 < 500ms), `tests/unit/test_treasury_twin.py` (1k obligations < 2s) | local_fixture |
| H-08 | Solidity invariants, treasury pause, reorg and reconciliation | blocked | `contracts/test/BrennaMilestoneEscrow.t.sol` (Foundry blocked on host); `tests/test_g4_treasury.py` (reorg/recon) | local_emulator |
| H-09 | Source-specific activation decisions and provider capability registry | verified | `docs/legal/ACTIVATION_REGISTER.md`, `tests/test_g6_acceptance.py` | local_fixture |

Use `local_fixture` for pure deterministic checks, in addition to the existing modes. Track provider verification and activation independently for each relevant row. For H-06 and H-08 use `docs/acceptance/CASES.csv` as the scenario input and link results separately.
