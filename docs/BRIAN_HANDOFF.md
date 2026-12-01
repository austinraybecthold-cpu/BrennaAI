# Brian Security & Production Handoff

**When:** After G6 is closed by Antigravity.  
**Goal:** Brian can harden and promote without rewriting application code.

## Surfaces That Must Already Exist

1. **Secret Injection**
   - Documented contract for injecting secrets (env / secret-store)
   - No secrets in Git, client bundles, or logs
   - Clear list of required production secrets

2. **Networking & TLS**
   - Production Compose / reverse-proxy configuration points
   - TLS termination surface
   - Internal vs external network separation already modeled

3. **Backup & Restore**
   - Off-host encrypted backup configuration
   - Demonstrated restore procedure (documented + tested in local/staging shape)

4. **Incident Controls**
   - Application / product / platform pause switches
   - Reconciliation runbook for uncertain external effects
   - Dead-letter handling

5. **Promotion Path**
   - Staging environment promotion that does not require application code changes
   - Feature / activation flags for legal and provider gates

6. **Remaining External Blockers**
   - Explicit list of items still requiring Brian or founder action
     (production credentials, final legal reviews, company formation items, etc.)

## What Antigravity Must Not Do
- Create external production accounts
- Move real funds
- Publish or accept contracts
- Assume Brian’s personal credentials license the company

## Success Criterion
Brian can take the G6 artifact, inject secrets, apply production networking/TLS, run backup drills, and promote to staging/production without needing Antigravity to rewrite core application logic.

## G6 sign-off record

For each surface record the owner, artifact path, specific local verification, deployment dependency and production decision. Attach the backup restore transcript, exact artifact digest, rollback migration decision, incident pause and resume authorization, and staging promotion commands. Record provider and jurisdiction decisions as pending unless approved by the responsible people. Keep secret values out of the record. Brian supplies environment-specific networking, credential provisioning, certificate configuration, operational ownership and release decision. Counsel and both founders supply the applicable activation decisions.
