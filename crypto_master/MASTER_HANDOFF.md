# BrennaAI Crypto Intelligence - master engineering handoff

Prepared for Austin Reynolds and Brian Mayberry. December 1, 2026. Version 0.1.0-prebuild.

## What this delivery accomplishes

This package converts the attached 26-page Gemini institutional crypto specification into an implemented starting repository. It includes backend code, pure quantitative modules, a Next.js interface, a SQL/Alembic schema, local Compose/CI configuration, dependency locks, tests, operational scripts and a task-specific continuation prompt. Antigravity should reuse these files and spend its remaining work on runtime assembly, actual provider verification and the explicit gaps.

The original PDF remains the product-intent reference, not evidence that its pasted snippets are executable. The verified-check report is authoritative about what ran here. This prebuild is not a finished production SaaS, legal clearance, a live trading bot, proof of alpha, or completion of every original Phase I gate. No guaranteed percentage of credit savings can be honestly stated.

## Scope and source corrections

The controlling mandate is spot BTC/USD and ETH/USD research and paper simulation. The PDF contradicts itself by reintroducing congressional/equity tracking in Section 5 and later retaining herding references. These are excluded. The broader BrennaAI Business OS and business DeFi subscriptions are not redefined by this crypto-specific delivery.

Section 18 code was flattened and incomplete: Compose/Python blocks were not line-valid, SQL cut off mid-table, and the proposed acceptance script did not verify its advertised SSE/RLS/failure claims. This repository uses new executable source files rather than copying damaged text verbatim. SQL/Alembic still require actual database execution on a Docker-capable machine.

Other corrected claims:

- An unanchored SHA-256 chain shows relative payload consistency, not independent prior publication time, market truth or profitability. Public verification states that limitation.
- Deribit summary data cannot alone yield signed 25-delta skew. The connector fetches ticker greeks and returns unknown when coverage cannot support interpolation. OI concentration is labeled as a proxy.
- Raw ERC-20 mint/burn units are not exchange netflows, necessarily USD value, or proof of market accumulation. Those fields are not fabricated.
- Synthetic inputs are useful for tests, while real historical observations remain necessary for dataset and research gates. The ML smoke report is conspicuously synthetic and deployment remains rejected.
- RLS depends on runtime roles and connection transaction context. An owner/superuser can bypass ordinary policies; runtime health checks reject such roles. No 'mathematically impossible' isolation claim is made.
- Educational wording and non-custody do not themselves establish legal exemptions or processor approval. The Phase II review register stays unsigned.
- Public endpoint access, 2-second alert delivery, unlimited compute, 70% margins and 60-75% quota savings are not guaranteed.

## Repository architecture

`quant/engine/` contains Decimal-based pure contracts, order-flow and volume-bucket metrics, event-shock thresholds, options interpolation, chronological baselines/backtesting, receipts, risk, slices and research utilities. External I/O lives in `backend/app/`. The frontend calls the versioned API and displays missing measurements as unavailable. Tenant data uses transaction-local tenant context and RLS; shared market observations are global.

Backend: Python 3.12+, FastAPI, Pydantic v2/settings, async SQLAlchemy/asyncpg, PostgreSQL/TimescaleDB, Redis, Celery. Frontend: Next.js App Router, TypeScript strict, React. Exact resolved Python packages are in uv.lock/requirements*.lock; JS packages are in package-lock.json. Floating image updates are not used in the local Compose file, though image digests/security scans still need Phase II review.

### Quantitative behavior already written

Contracts reject unsupported assets, nonpositive order size, nonfinite financial values, binary-float financial input, naive timestamps and invalid OHLC/book envelopes. Order-flow imbalance is computed from adjacent same-asset best-level snapshots. Taker ratio returns unknown without sellers. Toxicity splits trades across equal-volume buckets and excludes incomplete buckets; it is explicitly a signed-trade VPIN proxy. Event shocks require greater than eight percentage points within fifteen minutes and a volume-burst condition. Skew interpolation requires bracketing signed deltas at a comparable expiry.

The backtester computes decisions using only prior available bars and fills at the next open. Fee, half-spread and fixed slippage scenarios reduce simulated cash; reports include net return, CAGR, drawdown, Sharpe/Sortino/Calmar, exposure, costs, trades and ending unrealized units. Costs are a research scenario, not a live execution estimate. Four baselines exist. The API marks its OHLC historical availability reconstruction explicitly. Walk-forward utilities enforce an embargo; the training CLI evaluates a constrained gradient-boosted classifier and keeps deployment rejected until cost-adjusted economic gates are met.

### Data ingestion already written

Coinbase reads closed one-minute BTC/ETH candles in bounded windows, upserts them, and stores current product books. Polymarket caches selected Gamma metadata and consumes observational trade-price events from its market stream; live protocol testing and actual volume-window alerting remain open. Deribit collects option OI summaries and a bounded set of ticker greeks, with null skew permitted. Ethereum requires mainnet, scans finalized ERC-20 transfer logs, validates block hashes, stores only mint/burn events idempotently and advances a checkpoint even in valid no-event intervals.

Feed heartbeats are separate from row existence. Data absence or stale sources are visible. The live signed-tick/L2-to-calculator pipeline is not yet connected; summary toxicity and regime stay unavailable/unclassified rather than invented.

### Authentication, paper execution and billing

Accounts use Argon2id hashes, signed expiring JWT HttpOnly cookies, per-request Origin/CSRF checks, encrypted TOTP secrets, replay blocking for MFA logins, Redis rate limits and immutable legal acceptance events. Local HTTP cookies intentionally have Secure=false; configuration rejects production. Full account recovery/revocation/email verification remains in the backlog.

Paper orders serialize on the tenant account, compare the idempotency key's request hash, and enforce required feed heartbeats, fresh books/position marks, kill state, no short selling, gross and per-position caps, daily loss/spread/cash limits. The simulator performs immediate-or-cancel fills, including partial fills and fees. It cannot send a real exchange order. Missing/failed Redis risk state does not enable trading. The kill state must be explicitly armed for one hour through the local CLI.

Stripe uses test-only keys, official SDK checkout, signed webhook verification, event deduplication and a basic subscription/grace downgrade implementation. Exact lifecycle replay/reconciliation and a provider abstraction are still needed. The scheduler expires grace entitlements. The runtime app never receives migration-owner credentials from Compose.

### War Room and evidence

Four roles: quant, macro/liquidity, adversarial review and synthesis. The first two run concurrently; critique and synthesis follow. SSE emits briefs as they become available and heartbeats while waiting. Official OpenAI/Anthropic SDK calls have bounded context/output and configured timeout/failover, with specialist-vs-synthesizer model routing when configured. Redis atomically reserves requests, conservative token capacity and global configured spend capacity before dispatch, with tenant-local caching. Missing provider configuration runs a clearly labeled evidence availability review rather than impersonating AI analysis. Observer evidence respects the 15-minute delay.

Configured conservative token rates must be set before paid SDK dispatch; zero rates reject requests. Provider invoices and account-side budgets remain authoritative. Citation validation checks record identity and claim shape. It does not prove every generated word or number matches a source, so numerical binding and actual-provider evaluation remain mandatory.

Receipt envelopes bind source content and metadata. Database chain writes use an advisory lock and append-only rows. A public verifier only exposes records explicitly public; publishing workflow/external timestamping remain open. A pure 24-hour post-mortem function is included, but scheduling, durable post-mortem storage and public share cards are not yet wired.

### User interface

Public landing, draft pricing, login/registration and draft terms; authenticated overview, market terminal, War Room, historical replay, paper broker, receipt verifier, and account/MFA screens. A responsive institutional dark/light design and keyboard command palette are implemented. Dashboards display actual API state or explicit unavailable/error states. No invented performance graph or real-money execution control is included.

The interface passed static typing and an optimized production build. Browser fixtures are supplied but could not execute here because the local Chromium launcher had no browser binary and the browser download was blocked. This is recorded as unverified rather than a visual approval.

## Original Phase I gate mapping

| Gemini step | Delivered source | Remaining gate |
| --- | --- | --- |
| 01 Foundation | Compose, schema, migration, CI, locks | Fresh Docker/database/role execution |
| 02 Market data | Read-only connectors, checkpoints, backfill/QA CLIs | Live schema/reconnect checks and multi-year audited coverage |
| 03 Intelligence | Tested calculators, options and flow normalization | Wire tick features, causal shock windows and complete surface attribution |
| 04 Backtesting | Tested chronological cost-aware baseline engine | Actual immutable datasets, richer execution scenarios and economic evaluation |
| 05 ML | Training CLI, anchored folds and holdout | Actual causal features, registry persistence, net economic lift and burn-in |
| 06 War Room | Orchestration, source IDs, SSE, SDK failover and reservations | Provider/Redis tests and claim-value grounding |
| 07 Paper | Risk rules, transactional IOC simulator, kill state, slice planner | Concurrent/fault integration, sliced scheduler and reconciliation drills |
| 08 SaaS | Next.js UI, auth/MFA, legal events, Stripe test path, exports | Browser/E2E/Stripe audit, alerts/cards/onboarding archive and security lifecycle |

## Verification and commercial handoff

The delivery report records exact local command results; 88 tests passed at the last full test run before packaging. A synthetic ML smoke executed without creating a deployable market model. Docker and real providers could not be accepted here; no credentials or paid API calls were used. Review `.antigravity/BUILD_STATE.json` for the next exact task and `docs/IMPLEMENTATION_BACKLOG.md` for measurable acceptance requirements.

Local entry: run the instructions in START_HERE.md. Phase II: use docs/BRIAN_HANDOFF.md. Keep the initial product as an honest research/paper service. Before any public production deployment or charges, complete the professional reviews, data/processor permissions, operational drills and written founder gates already specified in the source. No live pilot is authorized by this repository.
