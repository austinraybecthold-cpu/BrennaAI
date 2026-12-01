# BrennaAI build handoff

1. Unzip into a separate staging directory. Open the existing isolated BrennaAI repo in Antigravity.
2. Paste START_HERE.txt and attach this extracted folder or give its path. The agent checks collisions and integrates files individually. Never overwrite existing state, configuration, source or uncommitted edits with the archive.
3. G0 starts with repository inspection. Groom the matrix only where repository evidence calls for it. Keep every scope item.
   Optional read-only collision report from the extracted directory: `python scripts/audit_workspace.py "/path/to/isolated-repo"`.
4. The handoff can be checked independently from its extracted root with `python -m unittest discover -s tests -p "test_prep*.py" -v`. Use Python 3.12 and the repo's Pydantic v2 lock for installing into the actual repo.

Starter assets include typed reference contracts, synthetic fixture data and a Next.js shell candidate under frontend/starter. That shell is design scaffolding. Wire it into the actual authenticated layout during G1. infra/compose.local.yaml is the infrastructure baseline. Map app services to the actual Dockerfiles at G1. docs/api/openapi.yaml is the initial endpoint contract. FastAPI's generated spec becomes the runtime artifact after reconciliation.

No application acceptance rows were closed here. The archive reflects a validated prep handoff and preserves unverified status for repository integrations. Any reference to “native USDC” in the inherited spec means the canonical network asset model. The Anvil fixture is an explicitly labeled local token deployment with six decimal places and zero real value.

## First workflow already runnable

Run `python -m reference_workflow.demo` from this folder. Its six regression checks run with `python -m unittest discover -s tests -p "test_reference_workflow.py" -v`. Integrate the assertions and workflow through existing production-shaped abstractions after G0. See reference_workflow/README.md for exact boundaries.

## Verify in one command

With Python 3.12+ and Pydantic v2 available, run `python scripts/verify_handoff.py`. The command runs the fixture tests and demo, then writes VERIFICATION_REPORT.txt. This covers all eight subscription combinations, independent cancellation and blocking queued effects after expiry, policy revision or cancellation. The reference databases are disposable. Actual checkout integration begins at G0.
