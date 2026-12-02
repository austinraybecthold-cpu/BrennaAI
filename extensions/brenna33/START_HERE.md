# Start here

Give this ZIP to Antigravity together with the instruction in ANTIGRAVITY_APPLY_33.txt. The original project is already there. This package adds the 33-idea expansion and does not contain an outdated replacement copy of the original platform.

## Preserve current work

1. Extract this ZIP as a separate folder, or let Antigravity extract it locally.
2. Open/read ANTIGRAVITY_APPLY_33.txt. It tells Antigravity how to inspect the current project, stage the add-on, run the checks, wire the existing identity/database/UI, and continue the integration.
3. Do not overwrite the existing app, migrations, environment files, original handoff PDF, or Antigravity's newer work.

Optional safe staging command:

```sh
python install_addon.py --project /absolute/path/to/your/current/project
```

That is a checksum-verified dry run. Add --apply to stage only under extensions/brenna33. Existing different extension files cause a refusal, never an overwrite. The installer makes no network calls or dependency installs.

## Run the local workbench independently

From this package directory:

```sh
uv sync --locked --extra api
uv run ruff check src tests integration install_addon.py
uv run mypy --strict src
uv run pytest -q
uv run python -m brenna33.cli init
uv run python -m brenna33.cli serve
```

Open http://127.0.0.1:8011/desk. The init command generates .env.research33 without printing the token and refuses to overwrite credentials. Open that file LOCALLY to copy its token into the local workbench. Never put this token in an AI chat, a commit, or a screenshot. The token stays in workbench memory, not browser storage.

For standalone Docker (not run on the build machine):

```sh
docker compose --env-file .env.research33 -f docker-compose.local.yml up --build
```

See docs/INTEGRATION.md for existing FastAPI/Next.js and PostgreSQL adoption. See docs/API_EXAMPLES.md for requests. The supplied SQLite database is genuine local persistence, but it does not replace PostgreSQL/Timescale acceptance in the original project.

## Actual status

The numerical engines and local workflow paths are tested. The PostgreSQL adapter, containers, current-project auth integration, rendered browser UX, actual market/provider data, economic performance, independent reviewers and customer demand still require the listed acceptance work. Read FEATURE_MATRIX.md and STATUS.json before assuming an idea is finished.
