# BrennaAI incident runbook

**Gate G6 status:** `pending_review`  
**Operating evidence:** `blocked_external` until operators, deployed controls and recovery drills are verified.

The incident commander owns containment and timelines. The on-call engineer operates controls. Assign Security, Data/Platform, Billing, Market or Treasury owners as applicable. Legal/Privacy owns notification assessment. Record incident ID, UTC timestamps, action owner, evidence IDs, and before/after checks. Obtain a second operator's approval for resumption, redrive with side effects, signer release, and production database cutover. Capture the deployed control IDs, console paths, metrics, contacts, escalation intervals, SLA thresholds, RPO and RTO in the on-call inventory. Unspecified values remain `pending_review`.

## 1. Global or service pause and Celery dead letters

1. Set the authorized durable pause at the smallest safe scope. Use global pause for ambiguous blast radius, broken shared control or integrity failure. Verify synchronous writes and external egress are denied, queued jobs check pause immediately before committing side effects, and the pause survives restarts. Keep health, evidence collection and authorized containment reachable.
2. Stop affected Celery schedules/enqueue paths and pause relevant consumers. Inspect active, reserved and retried jobs, identified by task ID and tenant-safe correlation ID. A worker pause cannot undo an already-submitted external action. For uncertain outcomes record a reconciliation hold.
3. Inspect the designated dead-letter queue or application failure store. Broker DLX behavior must be verified. For Redis-backed Celery, require an explicit failure store with delivery evidence and test visibility-timeout behavior. Capture task ID, attempt count, dependency, failure class, deployment version, idempotency key reference and redacted audit trail. Preserve the original record.
4. Fix root cause. Compare pending work with DB outbox and external receipts. Quarantine poison jobs and unresolved outcomes. Redrive a small reviewed batch with the original logical idempotency key and stable tenant context. Apply retry caps, backoff and queue-rate limits. Acknowledge source records only after the configured durable handoff.
5. Verify queue depth, replay duplicates, application audit events and side-effect counts. Reopen gradually after reviewing error rates and dead-letter age. Roll back to pause on any unexpected effect.

## 2. Market paper-broker kill switch and stale-feed recovery

1. Disable paper order admission and fill generation. Quarantine queued signals and mark affected market outputs stale. Preserve simulated positions, order/fill IDs, strategy generation and input watermark. Live execution remains outside the approved scope.
2. Compare event time, ingestion time, source sequence, heartbeat, provider health and local clock. Identify gaps, duplicate sequence IDs and out-of-order updates. Keep stale time and confidence visible.
3. After provider recovery, fetch an authorized snapshot/backfill into a quarantine stream. Validate schema, symbol/venue mapping, event time, sequence continuity, freshness, duplicate handling and point-in-time availability. Rebuild derived metrics and reconcile paper orders and positions against the last confirmed watermark.
4. Require consecutive fresh checks against the configured threshold and an approved reconciliation result. Start with a read-only shadow replay, retire queued signals from the prior generation, then allow a limited paper-only restart. Reassert the switch on regression.

## 3. Treasury payment pause, reorg and reconciliation

1. Reject new payment requests and suspend scheduling, Safe proposal submission, signing and broadcasting. Freeze signer policy independently. Inventory in-flight proposals and broadcasts. A pause cannot reverse chain activity. Keep production external execution disabled.
2. Record chain ID, asset contract, transaction hash, Safe nonce when applicable, block height/hash, parent hash and associated event identity. Compare canonical hashes against stored checkpoints and a trusted independent view where configured. A parent/hash mismatch, missing receipt or receipt block-hash change moves affected transactions to a contested state. Use only supported confirmation or finality semantics for the configured environment.
3. Find the last common canonical checkpoint. Replay canonical transfers and contract events forward with a bounded rescan. Distinguish orphaned from pending/reincluded activity. Post compensating ledger entries to reverse orphaned effects without rewriting original history. Deduplicate canonical logs with chain ID, block hash, transaction hash and log index; preserve a separate stable business idempotency key across resubmission.
4. Reconcile opening balance plus canonical movements to ending token balance and compare per-obligation amounts, escrow liabilities, Safe state and unsettled commitments. Use six-decimal integer units for the local asset. Record and quarantine every variance. Query canonical outcomes before retrying a payment. A timeout alone does not authorize another transfer.
5. Resume only after required finality/checkpoint criteria, zero unexplained differences, risk approval and a successful local test settlement. Stop again if canonical agreement or ledger controls regress.

## 4. PostgreSQL backup and verified restore drill

- [ ] Confirm backup owner, encryption/key access, retention, region, last base backup, WAL continuity and offsite recovery access. Confirm RPO/RTO targets and PostgreSQL major version. Log evidence without connection values.
- [ ] Verify physical backup manifests and WAL with compatible PostgreSQL tools where applicable, or verify provider backup evidence for managed snapshots. Use `pg_verifybackup` for compatible physical backups. Record backup ID, target timestamp and verification output.
- [ ] Restore into an isolated environment with external network effects disabled and job runners stopped. Verify cluster version/extensions, schema migrations and recovery target. Record start/end times and any missing WAL or keys.
- [ ] Check representative row counts and record-level checks, constraints, application health, RLS with two test tenants using runtime credentials, encrypted object/key access, and ledger/outbox invariants. Verify a known write just before the target exists and a known write after it is absent.
- [ ] Calculate observed data loss and restore duration against RPO/RTO. Obtain reviewer sign-off, log corrective actions, and clean up temporary restored data according to retention policy. Perform production cutover only after explicit incident authorization and a separately reviewed plan.

## 5. Redacted evidence bundle and offline verification

1. Collect the minimal authorized scope for the incident into an isolated directory. Include UTC timeline, actor roles, deployment ID, relevant settings versions, audit IDs and control/restore results. Exclude raw secrets, tokens, private keys and unnecessary tenant or personal data. Record purpose, access list and retention deadline.
2. Create a manifest covering the payload, with sorted safe relative filenames and SHA-256 digests. Reject symlinks, absolute paths, parent traversal, duplicate names and unexpected extras. Record the hash tool/version and the artifact scope.
3. Sign the manifest with an approved organizational signing identity, or communicate its digest through an independently authenticated channel if permitted. Keep signing custody separate. Transfer the encrypted, access-controlled bundle with chain-of-custody metadata.
4. On an offline verifier, authenticate the manifest signature or trusted manifest digest first. Inspect safely staged relative paths, compare the file inventory, then run `sha256sum --strict --check SHA256SUMS` from the payload root on systems with GNU coreutils. Record manifest identity, verification timestamp, result and reviewer. Treat any mismatch, missing entry or unauthenticated manifest as a verification failure.

**G6 acceptance:** Witness and record all five exercises with an approved operator and independent reviewer. Every control requires environment-specific evidence. No completed drill or clearance is asserted.

### Operational references

- [Celery Redis broker and visibility timeout](https://docs.celeryq.dev/en/latest/getting-started/backends-and-brokers/redis.html)
- [PostgreSQL backup verification](https://www.postgresql.org/docs/current/app-pgverifybackup.html)
- [Ethereum JSON-RPC reference](https://ethereum.org/en/developers/docs/apis/json-rpc/)
