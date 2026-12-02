# Repository instructions

Read `.antigravity/BUILD_STATE.json` and `MASTER_HANDOFF.md` before edits. This is an existing prebuild, not a request to start a new scaffold.

Use Python 3.12+, Decimal for financial arithmetic, Pydantic v2 contracts, UTC-aware dates and point-in-time feature availability. Keep pure numerical logic in `quant/engine/`, external I/O in `backend/app/`, UI in `frontend/`.

No secrets in source, logs, screenshots or commits. `.env` stays local. Runtime containers receive the application-role database URL, never the migration-owner URL. PostgreSQL/Redis bind only to loopback for local development.

Use deterministic tests and explicit failure results. Unknown measurements remain null/unavailable. Do not fabricate observations or economic performance. Hash chains demonstrate consistency, not independent time attestation. Citations demonstrate record identity, not automatic semantic correctness.

Run `uv run ruff check backend quant tests scripts infra/migrations`, `uv run mypy --strict backend quant`, `uv run pytest -q`, and frontend typecheck/build. Add focused tests for meaningful behavior changes. Browser tests are separate from Python/API tests. Report unexecuted integration checks explicitly.

Spot BTC/USD and ETH/USD research/paper only. No equity/congressional module, trade-enabled exchange integration, live charges or deployment. Preserve the Phase II founder/legal/security gates. Existing broader BrennaAI services are outside this handoff and must not be overwritten.

Record a task as verified only after its acceptance commands run successfully. Keep local git history if available; do not push remotely without authorization. Preserve unrelated working changes.
