# All 33 ideas - implementation coverage

Every row has an implemented engine, service workflow or operational artifact. This is coverage of reusable support, not 33 production-complete features. Human actions and live/production acceptance remain explicit.

| # | Approved idea | Delivered implementation | Remaining evidence/integration gate |
| --- | --- | --- | --- |
| 1 | Accountable thesis lifecycle | thesis service + append-only ledger | Independent timestamp attestation and forward market evidence |
| 2 | Point-in-time evidence | Snapshot + as_known + capture ledger | Licensed historical vintage data and capture attestation |
| 3 | Verified numerical claims | calculate allowlisted arithmetic + API | Wire generated narrative to verified claim objects |
| 4 | Measured uncertainty and abstention | forecast scoring + calibration + coverage | Model-specific interval validation |
| 5 | Model deterioration | model_health + model review events | Live monitoring scheduler and genuine forecasts |
| 6 | Fragile-assumption replay | simulate + scenario grids + blind replay | Historical tick replay provider and queue modeling |
| 7 | Misleading-backtest controls | causal_splits + trial registry + corrected p-value gate | Valid statistical tests, DSR/PBO and cost-adjusted evaluation |
| 8 | Continuous reconciliation | reconcile execution observations | Real connectors and automated attribution |
| 9 | Size-aware liquidity | capacity depth-walking calculation | Live multi-venue books and validated impact model |
| 10 | Connected exposures | exposure bounded dependency scenarios | Audited exposure inventory and calibrated relationships |
| 11 | Event information value | matched event-study comparator | Causal identification and licensed point-in-time event data |
| 12 | Evaluated War Room | agent_comparison + debate validation | Integrate real agents and independent graders |
| 13 | Adversarial failure suite | fault predicates + regression tests | Provider chaos, spoofing evaluation and security review |
| 14 | Meaningful-change workflow | material_changes + thesis updates | Live alert delivery and customer usability evaluation |
| 15 | Portability privacy deletion | tenant research export + rights + retention inventory | Production encryption, backup purge and legal retention policy |
| 16 | Focused customer and archive | BTC/ETH scope + research archive | Customer validation and actual paid market demand |
| 17 | Independent forecasting challenge | league entry locks + fixed-case scoring | Independent evaluator and authentic forward outcomes |
| 18 | Incremental contribution | paired forecast contribution + block bootstrap | Ablation experiment data and robust inference |
| 19 | Blind historical exercises | blind session service + time filtering + answer locks | Authentic unfamiliar historical scenarios |
| 20 | Cost-aware alert preferences | alert_policy expected-loss threshold | Calibrated supplied probabilities and user research |
| 21 | Data-use permissions | Rights + lineage intersection + expiry enforcement | Actual commercial licenses and contract review |
| 22 | Independent technical review | review request/evidence/attestation ledger | Actual qualified external reviewers |
| 23 | Design partners | consent-scoped partner observations + value metrics | Actual partner recruitment, interviews and payment evidence |
| 24 | Commercial incentives | conflict disclosures + publication gating | Accurate sponsor disclosures and independent governance |
| 25 | Corrections and incidents | incident lifecycle + affected-report links + outbox | Real notification delivery and response team |
| 26 | Reverse stress testing | bounded grid reverse_stress search | Calibrated scenarios and broader optimization research |
| 27 | Research committee | independent sealed ballots + closed review reveal | Verified identity and production access controls |
| 28 | Missing-information investigator | rank_information declared-estimate prioritization | Learned information values and evaluation |
| 29 | Private forecasting leagues | league membership + deadline checks + scoring | Customer validation and independent outcome resolution |
| 30 | Research failure library | failure-case capture + tag similarity search | Authentic reviewed failure cases |
| 31 | Bounded question generator | deterministic question proposals + budget reservations | Approved autonomous executor and real data |
| 32 | Embeddable verification | versioned FastAPI surface + OpenAPI + export | Production auth, billing, rate limit and client integration |
| 33 | Customer-controlled environment | network-free core + local containers + export | Production on-prem deployment, keys and independent security validation |

Primary source paths: src/brenna33/evidence.py, forecasting.py, scenarios.py, workflows.py, research_tools.py, service.py, store.py, postgres.py, api.py and catalog.py. Tests exercise actual local behavior; PostgreSQL, Docker, external feeds, model APIs and browser rendering were not accepted on this build machine.

An original master PDF is not modified or replaced by this package.
