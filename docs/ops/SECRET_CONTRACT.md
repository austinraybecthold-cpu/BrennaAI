# BrennaAI secret injection contract

**Gate G6 status:** `pending_review`  
**Accountable roles:** Platform Engineering and Security  
**Production evidence:** `blocked_external` until deployment identities, store policies, adapter behavior, and rotation drills are verified.

## Injection and separation

Map the keys below to the existing settings interface in deployment configuration. These names are a proposed contract. Record the actual setting name and consumer for each key in the deployment inventory. The deployment adapter resolves secret references to the format the service already accepts, using a runtime-mounted file where supported or process-scoped environment injection otherwise. Use the same immutable application artifact across environments. If an existing interface lacks a required control, record the gap and keep the affected activation closed until it is implemented and tested.

| Environment | Source and scope |
|---|---|
| Local | Git-ignored local settings or a developer-scoped secret store. Use disposable database and Redis credentials, generated local keys, Stripe test mode, mocks or approved sandbox tenants, and Anvil only for Treasury. Check in placeholders only. |
| Staging | Separate workload identities, namespaces, provider accounts, keys, OAuth registrations and webhook endpoints. Inject from the managed store at startup. Treasury uses Anvil by default. Testnet is separately gated and uses test assets and an isolated signer only. |
| Production | Runtime injection from per-service managed secret-store paths by workload identity. Use separate store access, KMS policy, provider projects and webhook endpoints. Production Treasury remains disabled for external execution. Stripe live credentials require billing activation. |

Use a path such as `brenna/<environment>/<service>/<name>`, with explicit ACLs by workload and per-key audit logs. Deployment identity can bind references without reading values. Workloads read only required keys. Human access is time-limited, logged and subject to incident or break-glass approval. KMS decrypt permission is bound to the workload and encryption context. Certificates and trust roots use platform-managed distribution. Keep values out of browser bundles, build arguments, CI logs, container layers, repository files, crash dumps, traces and evidence exports. Disable settings dumps and reject missing required values at startup for enabled capabilities. Disabled capabilities must stay disabled even if relevant keys are present. Keep nonsecret settings in versioned, access-controlled deployment configuration.

## Service key inventory

| Service | Contract keys | Scope and constraints |
|---|---|---|
| platform | `PLATFORM_DATABASE_DSN` | Per-workload login where feasible. Runtime role is `NOSUPERUSER NOBYPASSRLS`, owns no tenant tables, and cannot inherit or assume privileged roles. Scope grants to required tables/functions. Use RLS and FORCE RLS on tenant tables. Bind tenant context from authenticated server-side identity within each transaction, clear it on pool reuse, and test missing context and cross-tenant reads/writes. Migration, backup and emergency roles are separate. |
| platform | `PLATFORM_REDIS_BROKER_URL`, `PLATFORM_REDIS_RESULT_URL`, `PLATFORM_REDIS_CACHE_URL` | Authenticate over TLS in shared environments. Grant ACLs by role, command, key and channel. Isolate broker from cache by instance where practical. Confirm actual broker topology and required Redis command surface. |
| platform | `PLATFORM_SESSION_KEYSET`, `PLATFORM_JWT_SIGNER_REF`, `PLATFORM_JWT_VERIFY_KEYSET` | Separate cookies/session signing from JWT signing. Grant sign permission only to issuer. Verifiers get public keys when using asymmetric JWTs. Pin accepted algorithms, issuers and audiences. Track active and previous key versions and token lifetimes. |
| platform | `PLATFORM_ARGON2_PEPPER_REF`, `PLATFORM_MFA_WRAP_KEY_REF` | Argon2id algorithm parameters are configuration and each password has its own random salt. Pepper is optional and only enabled if the current verifier has a supported versioned migration path. Encrypt TOTP seeds with a dedicated wrap key. Store recovery codes as verifiers, not recoverable plaintext. |
| platform | `PLATFORM_STORAGE_IDENTITY_REF`, `PLATFORM_FILE_KMS_KEY_REF` | Prefer short-lived workload identity. Scope bucket and prefix operations, tenant-aware access and KMS context. Keep backup and file-storage keys separate. Test decrypt/read access and version recovery after key rotation. |
| billing | `BILLING_STRIPE_TEST_KEY`, `BILLING_STRIPE_LIVE_KEY`, `BILLING_STRIPE_WEBHOOK_SIGNING_SECRET`, `BILLING_STRIPE_MODE` | Inject only the key for the selected mode. Prefer restricted API permissions; scope by checkout, subscription or webhook duty. Separate webhook secrets per endpoint and mode. Verify the raw request signature, allowed event types and account/mode before idempotent processing. Keep the three product and price mappings server-side. |
| model_gateway | `MODEL_OPENROUTER_API_KEY`, `MODEL_PROVIDER_<ID>_API_KEY`, `MODEL_ALLOWED_PROVIDER_IDS`, `MODEL_ALLOWED_MODELS`, `MODEL_ALLOWED_REGIONS`, `MODEL_COST_CAPS` | One service project/key per environment or tighter billing boundary. Enforce tenant and global caps, request and token limits, egress allowlists and fail-closed provider selection. Require written evidence for data residency and retention. Disable fallback to unapproved providers. Unverified routing guarantees are `blocked_external`. |
| business_os | `BUSINESS_OS_GRAPH_CLIENT_ID`, `BUSINESS_OS_GRAPH_CLIENT_SECRET`, `BUSINESS_OS_GRAPH_TOKEN_WRAP_KEY_REF`, `BUSINESS_OS_GRAPH_AUTHORITY` | Separate confidential-client registrations and redirect allowlists by environment. Client ID and authority are configuration. Evaluate delegated `Mail.ReadBasic` and `Calendars.ReadBasic` for metadata-only use. Request offline access only if approved and needed for refresh. Encrypt tokens per tenant/connection, fence consent by tenant, and revoke/disconnect on approval withdrawal. |
| market | `MARKET_EDGAR_USER_AGENT`, `MARKET_PROVIDER_<ID>_KEY` | EDGAR User-Agent is configuration using the approved organization identifier and monitored contact. Centralize EDGAR rate limiting, backoff and caching. Spot credentials are read-only with no order, withdrawal or trading permissions. Gate ingestion and display by data license. |
| treasury | `TREASURY_RPC_URL`, `TREASURY_CHAIN_ID`, `TREASURY_SAFE_REF`, `TREASURY_SIGNER_REF`, `TREASURY_ASSET_REF` | Treat URLs with access tokens as secrets. Verify environment-specific chain identity and asset contract before enabling operations. Use Anvil and `TEST_USDC_6DEC` locally. Maintain signer custody outside the app for any separately approved testnet Safe. No mainnet RPC or signer credentials, private keys or seed phrases are permitted. Mode defaults to local simulation or disabled. |

## Rotation, failure and rollback

Proposed cadence, `pending_review`: prefer dynamically issued database, storage and workload credentials where supported; rotate scoped static API keys, Redis/database credentials, OAuth client secrets, session/JWT signing keys and webhook secrets at most every 90 days or sooner when expiry or provider policy requires it. Review KMS and pepper version status quarterly. Rotate wrapping keys according to approved KMS policy and rewrap with verified recovery before retiring old versions. Record maximum overlap by credential type. Keep token-signing verification keys only through the validated maximum lifetime window unless compromise requires immediate revocation. Preserve historical decryption capability during planned rotations until migration and restore checks pass.

1. Inventory current versions, owners, dependent jobs, maximum lifetime and rollback evidence. Create or activate the replacement with the same scoped privileges.
2. Update the runtime reference and roll affected workloads or use their verified reload mechanism. Rotate peer trust in safe order. Use dual validation only if supported and when the previous key is trusted. Otherwise pause the affected capability for a coordinated cutover.
3. Verify startup, allow and deny probes, webhook/JWT behavior, decrypt/read compatibility, consumers and audit logs. Revoke the old secret after the approved overlap and verify denial. Roll back to a still-trusted version only.
4. On suspected compromise, pause affected capabilities, revoke or isolate immediately, invalidate dependent sessions/tokens where applicable, rotate affected credentials, preserve redacted evidence, and follow the incident runbook. Log versions and timestamps without values.

**G6 evidence:** Per-environment setting map, workload ACL test results, RLS and pool-isolation proof, secret-scanner output, store audit policy, review owner and date, witnessed rotation drill and documented revocation test. Current verification `pending_review`.

### Provider references

- [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)
- [Stripe API keys](https://docs.stripe.com/keys) and [webhook signature verification](https://docs.stripe.com/webhooks/signature)
- [Microsoft Graph permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [SEC EDGAR fair access](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
- [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection)
