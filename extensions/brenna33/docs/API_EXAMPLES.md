# API operations

This API is local-only by default. It makes no external calls. An operator supplies actual evidence or explicitly labeled hypothetical calculation inputs. The /desk page accepts a generated local token in memory; never paste it into a chat or commit it.

All protected requests require Authorization: Bearer <local token>. In the original-app bridge, the original authenticated session and CSRF dependency replace local tokens. User-supplied tenant headers are never trusted.

## Resource registry

POST /api/v2/research33/resources accepts `{"kind":"...","payload":{...}}`. Required fields for every kind are in `src/brenna33/catalog.py:RESOURCE_REQUIREMENTS`. Inspect GET /openapi.json or /docs. IDs and resource versions are returned by successful creates.

Kinds: source, thesis, experiment, review, partner, conflict, incident, committee, league, blind_session, failure, model, question.

Source payload fields: observed_at (aware ISO timestamp not in the future), payload (actual source object), license_id, permitted (display/export/share/ai/derived), reconstructed (boolean), optional expires_at. Registration time is the local capture time. The system does not retroactively attest original availability or verify upstream authenticity.

Thesis payload fields: title, symbol (BTC/USD or ETH/USD), hypothesis, deadline, invalidation, source_ids, resolution={field,operator,threshold}. Operators: gt/gte/lt/lte. Thresholds are decimal strings. Evidence must already exist in the same tenant. Registration freezes the original; later revisions append explanations without rewriting it.

## Lifecycle actions

POST /resources/{id}/actions accepts `{"action":"...","expected_version":1,"payload":{...}}`. Reload the resource after a 409 conflict. Never blindly retry a stale write.

- Thesis: register; revise (explanation); withdraw (reason); resolve (observation_ids). Resolution requires the horizon to have passed and an observation within the numeric resolver's declared tolerance.
- Committee: ballot (assessment,evidence_ids), then close. Members submit once. Peer assessments stay hidden until all have submitted or the deadline has passed and an owner closes the review. Database administrators remain a trust boundary; this is application sealing, not end-to-end ballot encryption.
- League: forecast (case_id,probability), then resolve (outcomes,evidence_ids). Only authorized members submit; deadlines are enforced. Latest eligible submissions are scored across the same declared cases. Missing forecasts are abstentions with separate coverage reporting.
- Blind session: answer (probability, optional explanation). One locked answer; source labels/future rows are redacted. Scenario provenance must still be audited for encoded leakage and prior familiarity.
- Experiment: reserve (task_id,cost), result (task_id,results), close. Reservations stay charged; no automatic refunds or external model dispatch occurs. Concurrent writes use optimistic versions and atomic tenant-chain transactions.
- Review: attest (findings,evidence_ids), assigned reviewer only. Stored statements are not automatic proof of reviewer qualifications or independence.
- Partner: observation (metric,evidence), withdraw_consent. No recruiting or messaging is performed.
- Incident: acknowledge, correct (correction,evidence_ids), close. External notification remains pending, not falsely reported delivered.

## Numerical claim verification

POST /verify-claim accepts operands=[[source_id,"nested.field"]], operation, optional expected decimal string. Operations: select, sum, difference, multiply, divide, percent_change. A mismatch is rejected. The response binds the operands and their source hashes; it does not certify the prose around a number.

## Pure research tools

POST /tools/{name} accepts `{"payload":{...}}`. Monetary values/probabilities must be decimal strings, not JSON floats. Tool endpoints: score, contribution, model-health, scenario, reverse-stress, capacity, exposure, reconcile, event-study, agent-comparison, alert-policy, material-changes, information, questions, disclosure, retention-inventory.

Example hypothetical reverse-stress request:

```json
{"payload":{"notional":"10000","loss_threshold":"1000","returns":["-0.03","-0.10","-0.20"],"spreads":["5","50"],"slippages":["5","100"]}}
```

This is a user-declared hypothetical grid, not a live forecast, historical event, global optimization proof or loss probability.

## Reads and exports

GET /features maps all 33 ideas. GET /resources?kind=thesis filters records. GET /resources/{id}/history preserves events subject to blind-review redaction and source rights. GET /integrity verifies the tenant chain. GET /export is owner-only and excludes unlicensed sources and unrevealed peer submissions; it is deliberately not a raw whole-ledger proof bundle. GET /failures?tags=stale,gap matches reviewed cases by tag overlap, not causal equivalence. GET /leagues/{id}/results requires a resolved league.

## Additional implemented operations

- Tool prediction-band: payload point, errors, optional alpha/minimum. It uses a held-out absolute-error quantile and labels time-series coverage as unguaranteed. Too little calibration data returns abstain.
- Thesis action prepare_publication: disclosed_conflict_ids plus expected_version. It checks the actual conflict registry and every source's share permission, then appends a prepared package. It does not publish anywhere.
- Experiment action run_task: task_id, cost, tool and inputs. Only score, capacity and reverse-stress execute. The engine reserves within budget first, records the input hash and result/failure, and makes no external spend. All other tools/code execution are rejected.
