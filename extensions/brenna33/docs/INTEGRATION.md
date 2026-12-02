# Integration into the current Antigravity project

Do not overwrite the original master PDF, current app, database migrations, environment files, dependency files, saved build state or updated work. The prior crypto bundle is already in Antigravity. This ZIP adds an extension.

1. Inspect current git status and app structure. Read this add-on's STATUS.json and FEATURE_MATRIX.md.
2. Run `python install_addon.py --project /absolute/existing/project` for a dry run, then add --apply after confirming the destination. It stages only under extensions/brenna33 and refuses different existing files.
3. From the extension, run `uv sync --locked --extra api`; run `uv run pytest -q`, `uv run ruff check src tests integration`, `uv run mypy --strict src`. The core itself uses the standard library only.
4. Standalone local workbench: `uv run python -m brenna33.cli init`, then `uv run python -m brenna33.cli serve`. Open http://127.0.0.1:8011/desk. Credentials are generated into an excluded local file, never printed. Open that file locally to obtain the workbench token. Do not send it to ChatGPT or Antigravity chat.
5. Existing FastAPI integration: install this extension into the same backend environment (`uv pip install -e './extensions/brenna33[api]'` from the original repository). Review integration/original_fastapi_bridge.py against the CURRENT identity model. Map user/organization IDs from trusted server context. Copy/adapt the bridge into the original project; explicitly mount its app under /research33. The mount is not applied by this ZIP.
6. The supplied React page/component can be copied into a NEW Next.js app/research33 route after checking for route collisions. Set the correct backend base URL. It uses original cookies and CSRF. The standalone /desk instead uses local bearer auth; these are two different supported access contexts.
7. SQLite is an actual offline event store, not a substitute for PostgreSQL completion. For the original production architecture, apply postgres/001_research33.sql with the migration owner after review, install [postgres], and inject PostgresStore(runtime_dsn) into create_app. Runtime role checks reject superuser/BYPASSRLS. Validate RLS, concurrency and connections on the real cluster before marking this integrated.
8. Import existing market observations only with actual license/use rights and explicit provenance. Original capture timestamps must not be backdated through this local-import API. Keep reconstructed and forward evidence visibly separate.
9. Connect registered numerical claims to the War Room's structured outputs. Continue treating retrieved text as data. The deterministic calculator verifies values, not arbitrary prose or source truth.
10. Wire the existing queue/scheduler to health checks, outcome horizon collection, frozen evaluations, correction delivery and bounded research tasks. This ZIP intentionally sends no notifications, trades or paid model requests.

## Required integration verification

Two-tenant read/write rejection through every API; non-bypass runtime DB role; concurrent reservations and stream conflicts; dataset cutoffs and overlapping outcome horizons; blind ballots and exports; revoked licenses; original auth/CSRF/MFA; browser dark/light/mobile behavior; actual provider grounding and economic evaluation. Preserve existing tests and add these without replacing the current test suite.

The standalone local bearer map is not an enterprise account system. Do not expose it publicly or store production tokens in browser storage. API body/rate limits, identity lifecycle and deployment hardening remain part of the original production gates.
