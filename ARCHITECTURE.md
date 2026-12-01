# ARCHITECTURE.md — BrennaAI

**Spec version:** 3.2  
**Status:** Governing  
**Rule:** Any significant deviation requires an ADR.

## 1. System Thesis
BrennaAI is a **closed-loop authority platform**:
detect → investigate → compare → propose → authorize → act → independently verify → measure → recover.

Three independently sellable services share one identity, tenant, billing, evidence, approval, and model-gateway core. Cross-product data movement is explicit and grant-based only.

## 2. High-Level Shape
Modular monolith.

```
Frontend (Next.js App Router)
    ↓ typed client (OpenAPI)
API (FastAPI)
    ├── platform/     identity, tenant, billing, approvals, evidence, connections, model gateway, jobs
    ├── market/
    ├── treasury/
    └── business_os/  (OS1–OS7)
PostgreSQL + TimescaleDB  |  Redis + Celery  |  Local object storage  |  Anvil (Treasury)
```

## 3. Core Shared Subsystems
| Subsystem              | Responsibility                                      | Key Rule                                      |
|------------------------|-----------------------------------------------------|-----------------------------------------------|
| Identity & Tenant      | Users, memberships, roles, multi-tenant isolation   | RLS + application-level checks (defense in depth) |
| Billing & Entitlements | Three independent subscriptions                     | Entitlement checked on every operation        |
| Action + Approval      | Typed ActionRequest lifecycle                       | Authorization ≠ acknowledgment ≠ verification |
| Evidence / Proof       | Independent outcome verification + receipts         | Verifier reads authoritative system after act |
| Model Gateway          | Allowlisted providers, cost controls, tool policy   | Never route private data to weaker providers  |
| Connections            | OAuth + CSV adapters, encrypted tokens              | Minimal scopes, purpose-bound                 |
| Outbox / Jobs          | At-least-once, idempotent, retryable delivery       | Celery ack ≠ external success                 |

## 4. Trust Boundaries
- Public site vs authenticated app
- Tenant isolation (RLS + explicit checks)
- Product entitlement boundary
- Source / connection permission boundary
- Legal / activation gate boundary
- Model tool boundary (no arbitrary shell/SQL/URL)
- External signer boundary (Treasury: SaaS prepares, customer signs)

## 5. Data Principles
- Fixed-point decimal for money; integer base units for tokens
- UTC storage, user-local display
- Every sensitive record carries tenant_id, product scope, provenance, version
- Cross-product access only via saved, re-checked grants
- Fixtures are labeled and deterministic; never presented as live observations

## 6. Key Decisions (see ADRs)
- Three independent subscriptions (not one bundled entitlement)
- Shared evidence core with domain verifiers
- Relational nodes/edges for Continuity (no new graph DB)
- Constrained AppSpec builder (no arbitrary code execution)
- Fixture-first external integrations
- Local/testnet first for Treasury; no mainnet in Phase I

## 7. Non-Goals (this build)
Autonomous live trading, leverage, yield optimizers, bridges, multi-chain routing, stablecoin issuance, pooled purchasing funds, arbitrary generated code execution, universal integrations, native ERP, SSO/SCIM, cross-customer benchmarks.

## 8. Request and worker transaction boundaries

API derives identity from the verified session. Resolve membership, role, entitlement, source permission, activation and approval on each operation. Use a transaction-scoped tenant setting under an application role that does not own tables. Keep migrations under a separate database role. The worker starts with minimal job identifiers and derives the latest execution scope from stored records. Verify export and stream authorization again at retrieval or delivery. Revocation requires invalidating scoped results and existing links.

Domain proposals store canonical typed input and immutable source and policy versions. An outbox transaction claims an action by expected version. The executor records provider acknowledgment separately. An independent read-side adapter checks the authoritative outcome using separate minimal permission and links the evidence. Retain redacted trace metadata in receipts and keep sensitive original payloads under explicit access controls.
