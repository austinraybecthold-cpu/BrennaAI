# Security and privacy boundaries

- Local core makes no network requests. The CLI binds only loopback. Compose exposes only 127.0.0.1. No website/link/deployment is created by the package.
- Local bearer tokens are generated into a private excluded file; never committed, printed, sent to a model or stored in browser localStorage. The workbench keeps a token in memory. The existing-app bridge uses the original authenticated/CSRF dependency instead.
- Tenant identity comes from server credentials/dependency, never client headers. SQLite reads are tenant-filtered; PostgreSQL uses tenant transaction context plus FORCE RLS and rejects superuser/BYPASSRLS runtime roles. Production checks remain mandatory.
- Events are append-only with per-tenant hash chains and atomic optimistic stream versions. Hashes are relative integrity checks, not external timestamps. Database/host administrators can still bypass storage controls and are an explicit trust boundary.
- Committee sealing is application visibility control, not cryptographic secret ballots against the host. Peer submissions are hidden until closure; history/export also redact them. Blind historical exercises redact declared label fields/future rows but need a dataset leakage audit.
- Evidence licenses are declared, not independently legally verified. Unknown/expired/insufficient grants reject protected uses. Free-form copied text needs a separate publication review.
- No customer funds, withdrawal keys, real exchange execution, brokerage operations, live subscription charges or legal filings occur here.
- Review records never prove reviewer qualifications/independence automatically. Partner consent and observations are recorded, not invented customer demand. Incident messages stay pending until integrated delivery exists.
- The core's secret-field filter is a narrow guard, not comprehensive DLP. Do not enter credentials, unnecessary personal data or confidential external records into evidence or notes.
- Whole-tenant deletion, backups, external processor retention and independently witnessed integrity require production design/review. Neither exports nor this package promise global erasure.
