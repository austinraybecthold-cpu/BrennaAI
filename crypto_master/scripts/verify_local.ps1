$ErrorActionPreference = "Stop"
uv sync --locked
uv run ruff check backend quant tests
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
uv run mypy --strict backend quant
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
uv run pytest -q
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Push-Location frontend
npm ci
npm run typecheck
npm run build
Pop-Location
