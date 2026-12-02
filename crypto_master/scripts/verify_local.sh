#!/usr/bin/env sh
set -eu
python -m compileall -q backend quant scripts
ruff check backend quant tests
mypy --strict backend quant
pytest -q
(cd frontend && npm run typecheck && npm run build)
