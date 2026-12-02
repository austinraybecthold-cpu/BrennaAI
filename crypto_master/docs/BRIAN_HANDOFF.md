# Brian Mayberry - Phase II review packet

Austin: product/application/quantitative delivery. Brian: infrastructure/security deployment authority. Both: budgets, equity/IP, pricing, commercial launch and any live pilot. These allocations come from the attached specification and are not evidence of signatures or regulatory authorization.

## Shipped review material

- `docker-compose.yml`: loopback-only local ports, application/migration credential separation, health checks and dependency order.
- `infra/production-review.yml`: non-root/read-only/cap-drop review reference. Not an executable complete production deployment.
- `infra/001_schema.sql` and Alembic migration: Timescale storage/compression/aggregates, tenant RLS and append-only ledgers.
- `.env.example`: variables without real keys.
- `scripts/backup.sh`, `scripts/restore_isolated.sh`: age-encrypted dump pipeline and explicit new isolated database restore. No restore drill has been executed.
- `docs/openapi.json`, tests, backlog and verified-check report.

## Blocking review evidence

Host ownership/budget; private repository MFA/permissions; SSH/VPN/firewall; container UID/volume semantics; TLS proxy and cookies; secrets per service; encryption at rest and off-host backups; immutable audit retention; database owner separation; tenant and admin access review; dependencies/images vulnerability scans and signed digests; incident response; storage sizing, eviction policy and time-series retention; restored database integrity; measured RTO/RPO and outage drills.

Runtime `.env` is for a developer workstation only. Move secrets to an approved store with separate services and roles before production. Do not ship owner/migration credentials to application, ingestion or worker containers. Review the raw application-role grants, auth SQL surface and receipt access before exposing any service.

## Launch register - blank by design

| Gate | Austin approval/evidence | Brian approval/evidence | Status |
| --- | --- | --- | --- |
| Entity, founder IP/governance and budget | Pending | Pending | Blocked |
| Actual product legal review and disclosures | Pending | Pending | Blocked |
| Data licenses and redistribution terms | Pending | Pending | Blocked |
| Host/security/tenant review | Pending | Pending | Blocked |
| Restore, monitoring and failure drills | Pending | Pending | Blocked |
| Payment-processor approval and live billing | Pending | Pending | Blocked |
| Staging reliability and unit economics | Pending | Pending | Blocked |
| Paid research beta | Pending | Pending | Blocked |
| Optional owner-funded live pilot | Separate approval | Separate key/security review | No adapter included |
