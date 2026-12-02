# Start here

1. Download and extract the full master ZIP. Keep the folder structure intact.
2. Open the extracted `BrennaAI_Crypto_Master` folder in Antigravity. If integrating into an existing repository, use a new branch and inspect differences before merging. Do not overwrite an existing project wholesale.
3. Open `ANTIGRAVITY_START_PROMPT.txt`, copy its entire contents, and paste into a new Antigravity chat. The PDF does not need to be attached again.
4. Let Antigravity run the already-written checks and start the Docker stack. It should continue from the saved state, repairing only observed failures and implementing the listed gaps.
5. Add your own provider keys only when the corresponding integration is ready to test. Public spot/prediction/options ingestion needs no exchange trading credentials. Ethereum requires your RPC endpoint. Model calls and Stripe test checkout need the appropriate keys and model/price configuration.

## Local prerequisites

Python 3.12+, Node 22+, npm, uv, Docker Desktop with Compose and outbound Internet. On Windows use PowerShell and Docker Desktop's Linux-container mode.

```sh
python scripts/init_env.py
uv sync --locked
uv run ruff check backend quant tests scripts infra/migrations
uv run mypy --strict backend quant
uv run pytest -q
cd frontend
npm ci
npm run typecheck
npm run build
cd ..
docker compose up --build -d
docker compose logs migrate backend ingestion
```

Open http://localhost:3000 and create an account. Free accounts see 15-minute delayed data, so fresh ingestion must run for at least that long before an evidence review has eligible records. Backend documentation: http://localhost:8000/docs.

## Optional keys and local operations

`init_env.py` creates local database/JWT/encryption secrets without printing them and refuses to overwrite `.env`. Open `.env` in your editor to add optional keys; keep it out of chats and git. Recreate affected containers after changes (`docker compose up -d --force-recreate backend ingestion worker beat`). Existing database volume passwords are not rotated by editing `.env`; follow a deliberate rotation plan instead.

Configure `ETH_RPC_URL` for Ethereum mainnet. For AI set `OPENAI_API_KEY`, `OPENAI_MODEL`, optional `OPENAI_SPECIALIST_MODEL`, and/or `ANTHROPIC_API_KEY` plus `ANTHROPIC_MODEL`. Set conservative maximum `LLM_INPUT_USD_PER_MILLION` and `LLM_OUTPUT_USD_PER_MILLION` across every configured model; zeros deliberately block paid model dispatch. Set account-side provider budgets too. Model names/prices must be checked at integration time.

For Stripe test mode, configure `sk_test_...`, the test webhook signing secret and Pro/Desk price IDs. Configure the webhook endpoint as `/api/v1/billing/webhook`. There is no live billing activation path in this build.

Paper mode starts killed. To arm it for one hour, after verifying feed freshness:

```sh
docker compose exec backend python -m scripts.arm_paper --local-paper-only
```

This does not grant a subscription. Use Stripe test subscriptions to obtain a paid test entitlement. No real exchange order code or customer exchange-key collection is shipped.

Additional commands:

```sh
docker compose exec backend python -m scripts.data_quality
docker compose exec backend python -m scripts.backfill --days 7
docker compose exec backend python -m scripts.verify_phase1
uv sync --locked --group ml
uv run python -m quant.train_regime your_audited_feature_dataset.csv your_local_model_report_directory
```

The acceptance harness intentionally does not print 'all Phase I gates passed'. It measures its implemented checks and leaves economic, production and external integration gates open.

## What to read next

- `MASTER_HANDOFF.md`: architecture, actual implementation, discrepancies and boundaries.
- `PROGRESS_TRACKER.md`: verified results and remaining checks.
- `docs/IMPLEMENTATION_BACKLOG.md`: exact engineering tasks and acceptance conditions.
- `.antigravity/BUILD_STATE.json`: machine-readable continuation point.
- `docs/BRIAN_HANDOFF.md`: infrastructure/security review and launch gates.
