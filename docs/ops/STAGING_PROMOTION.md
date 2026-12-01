# BrennaAI staging-to-production promotion

**Status:** `pending_review`. Registry, hosting, deployed control evidence and Brian's approval are `blocked_external` until supplied. Treat the Compose file as a deployment contract to prove against the selected images and environment.

## Stage immutable artifacts

- [ ] Record source commit, CI run, SBOM, vulnerability scan, image signatures and immutable digest for every image. Verify runtime versions and use the same application digests in staging and production. Change configuration, secret references, domains, limits and flags through deployment tooling. If staging exposes a code incompatibility, create and retest a new release.
- [ ] Verify image contracts. API and worker use UID/GID 10001, import the configured FastAPI/Celery targets, and contain the same `brenna-secret-env` adapter. It parses trusted mounted key/value files using an allowlisted format, rejects malformed or duplicate keys, never sources a shell script, and replaces itself with the requested program without logging settings. Map the mounted keys to the existing settings interface. Verify the health route, worker remote-control ping and Next.js standalone server. Give Next.js any required writable cache through an explicitly scoped mount.
- [ ] Confirm selected image UIDs, entrypoints and data paths. Pre-provision ownership of database, Redis and Caddy volumes for the configured users. Verify owner and mode on host secret files and container readability as each runtime UID. Compose file-backed secrets can retain host ownership semantics. Provision separate Redis application and health ACLs. Keep PostgreSQL bootstrap and migration credentials outside the API/worker secret files. Validate authenticated runtime roles and RLS.
- [ ] Confirm edge/data segmentation and firewall rules. Only Caddy publishes host ports. Restrict API/worker egress to approved destinations with host firewall or equivalent controls. Docker network names do not enforce domain allowlists. Validate public DNS, TLS, forwarded headers, API path behavior and that services on internal networks are inaccessible externally. Keep private readiness diagnostics out of public responses.
- [ ] Validate deployment manifests without printing secrets. Run `docker compose --env-file <nonsecret-config> -f infra/compose.prod.yaml config --quiet`; test Caddy config and TLS in staging. Production is blocked if any command, mount or healthcheck differs from the verified image contract.

## Prove recovery and release controls

- [ ] Run every fixture test, tenant isolation and authorization probes, verified jobs, dead-letter redrive and kill-switch drills. Keep live market orders and external Treasury movement disabled. Preserve the activation register, permissions and subscription entitlement gates. Keep Stripe in test mode until live billing is independently approved.
- [ ] Run the PowerShell drill on a quiesced, isolated staging clone, using a dedicated restore cluster with compatible PostgreSQL, TimescaleDB and client tools. Configure trusted libpq service/pass files and an encrypted work directory. Confirm both service aliases resolve to the intended clusters and all scheduled jobs/egress are disabled. Supply representative schema-qualified tables, including a hypertable where applicable. The script validates archive integrity through restore and row counts. The separate incident runbook covers role/RLS checks and PITR evidence.
- [ ] Record RPO/RTO targets, last verified backup/restore IDs, migration plan, downgrade compatibility, and rollback image and configuration references. Use backward-compatible expand/contract migrations across the rollback window. Keep destructive migrations out of the promotion unless a separately reviewed cutover and recovery plan exists.

## Promote and roll back

1. Require Brian's release decision and independent Security/Operations evidence in the change record. Confirm the deployment window and responsible on-call engineer. Keep unapproved integrations disabled.
2. Take the prescribed backup/checkpoints, stop affected schedules, run reviewed migrations separately, and start the new release. Smoke-test API, frontend, worker and database. Check tenant boundaries, pending job handling, egress, audit trails, platform errors, latency and queue age against agreed thresholds.
3. Stop promotion on failed health or isolation checks, unexpected writes, breached thresholds or any unreconciled side effect. Pause affected workflows and quarantine uncertain jobs.
4. Restore the prior digest and configuration if schema and side effects allow. For an incompatible schema or uncertain external state, maintain the pause and use the vetted forward-fix or restore/reconciliation plan. Verify data and queues before resuming. Record actions, test results and any remaining variance.

**Brian sign-off criteria:** Exact artifact and deployment config IDs; passing fixture and staging checks; evidenced backup/restore and rollback drills; scoped secret and RLS evidence; verified ingress and egress; confirmed legal activation and billing separation; named rollback owner and timestamped approval. Every missing item remains `pending_review` or `blocked_external`.

[Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets) · [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [PostgreSQL pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html)
