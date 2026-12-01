# Antigravity Execution Brief — Credit-Efficient Path

**Purpose:** Reduce token/credit burn while increasing quality and completeness.  
Read once during G0. At resume load only workspace rules, state, active rows, relevant spec sections and files changed since the last verified commit.

## Parallelism Rules (after G1)
Once shared foundation (G1) is solid and negative auth tests pass:

| Parallel Track A          | Parallel Track B              | Parallel Track C            |
|---------------------------|-------------------------------|-----------------------------|
| OS1 Immune + OS2 Decision | OS3 Builder + OS4 Continuity  | OS5 Resolution + OS6 Buying |
| Market data hygiene       | Treasury policy + intents     | OS7 Proof + shared evidence |

Finish shared primitives first. Default to one agent. Use parallel tracks only when available and economical, with disjoint paths and focused task packets. One integrator owns migrations, generated clients, shared interfaces, matrix and state. Each packet lists requirement IDs, owned paths, prerequisites, verification and evidence to return. Close gates G2–G4 in order even when implementation overlaps.

## Do-Not-Rediscover List
Antigravity must **not** spend turns re-researching:
- Stack choice (locked in Master Plan + AGENTS.md)
- Billing model (three independent subscriptions)
- Whether to implement all seven OS modules (yes)
- Graph database vs relational nodes/edges (relational)
- Temporal / new event bus (not needed initially)
- General-purpose IDE ambitions for the builder (constrained only)
- Broad competitor scans or “is this novel?” analysis
- Live mainnet / production keys (local/testnet + fixtures first)

Only research a concrete blocker (exact API shape, current rate limit, exact OpenZeppelin version, etc.).

## Fixture-First Policy
- Every external dependency gets a labeled deterministic local implementation first.
- Real provider calls are verification only and must be clearly marked.
- Missing credentials → blocked verification status, never invented success.
- Negative paths (stale, unauthorized, timeout, reorg, injection, dupe) are first-class.

## State Discipline
1. Start session → read `BUILD_STATE.json` + current gate rows in `BUILD_MATRIX.md`.
2. Do the `next_exact_task`.
3. After meaningful work → update matrix row(s) + `BUILD_STATE.json`.
4. Before ending session → write the new `next_exact_task`.
5. Never leave the state file stale.

## Evidence Standard
A requirement is complete only when:
- Code exists and is typed
- Test or demo script exists
- Evidence path is recorded
- Verification mode is truthful
- Negative/unauthorized cases are covered where relevant

## Brian-Ready Surfaces (must exist by end of G6)
- Documented secret-injection points / secret-store contract
- Production Compose / reverse-proxy / TLS configuration surface
- Backup + demonstrated restore procedure
- Incident pause / reconciliation runbook
- Staging promotion path that does not require application rewrites
- Clear list of remaining external blockers (credentials, legal, Brian actions)

## Session Hygiene
- Prefer focused tests during edits; full relevant suite at gate close.
- Keep commits small and reviewable.
- No artificial “session count” limits. Quality and completeness beat speed theater.
- When blocked: state exact dependency, completed independent work, and next minimal action. Then continue unblocked work.

## Final Output Expectation
At G6 close:
- Complete local/sandbox product for all three services + OS1–OS7
- Full evidence matrix
- Honest external activation ledger
- Brian surfaces ready
- Single next founder action surfaced (nothing more)

## Gate close and resume
- Compare the last verified commit, current HEAD and changed paths. Invalidate only evidence affected by a diff, changed dependencies or environment, then retest that slice and its shared dependents.
- Capture exact command, exit code, duration, commit or dirty-diff identifier, fixture ID, sanitized output and verification mode under `docs/evidence/<gate>/<requirement>/`. Record test counts and screenshots where applicable. Link the actual run artifact in the matrix.
- Mark local implementation and verification separately from provider and commercial activation. Record missing secrets as named external blockers, with an owner and the next check that needs them.
- At pause time commit scoped work when clean and authorized, or record the dirty files and checks run. Set the next task to one testable increment with its exact command. Never clear a previous nonempty resume record merely because the overlay ships an initial template.
- Commit dependency resolution once in the repository lockfiles. Use capped output and failure excerpts. Run G6 suites once after integration, rerunning affected checks after fixes.
