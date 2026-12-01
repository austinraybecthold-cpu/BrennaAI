# Local reference workflow

From the extracted root, run `python -m reference_workflow.demo`. It uses the Python standard library and disposable SQLite files. Verify it with `python -m unittest discover -s tests -p "test_reference_workflow.py" -v`. The CLI seeds a synthetic overdue issue and exercises proposal, digest-bound approval, execution acknowledgment, read-only source verification and a receipt.

## Reuse in the real repo

1. At G0 audit the target repository. Reuse any existing action, approval, receipt and fixture adapters.
2. At G1 translate the workflow assertions into its API/database/worker tests using server-derived identity, product entitlement, source authorization, approval expiry and version binding. Put action changes and outbox events in the same PostgreSQL transaction.
3. Adapt fixture execution to the real worker interface. The reference adapter can check its own stable action marker before repeating an effect. For providers with uncertain outcomes, reconcile using the provider's actual capabilities before any retry.
4. Route independent verification through a read-only adapter and hook the resulting status to the shared receipt UI. Keep fixture identity, SQLite schema and the trusted CLI execution entry point isolated from production.
5. Close the relevant G1, OS1 and OS7 rows only after real repository integration tests pass. The reference does not establish PostgreSQL RLS, authentication, endpoint authorization, durable outbox behavior, provider connectivity or browser proof.
