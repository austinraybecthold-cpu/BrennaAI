# BrennaAI workspace rules

Build the complete local/sandbox product across Market Intelligence, Business Treasury and Business OS (OS1–OS7). The governing PDF includes an execution addendum followed by the full v3.2 product specification. See PRODUCT_SPEC.md for section references. Keep work inside this isolated business repository.

- On first run reconcile existing files, lockfiles, instructions and verification against the overlay. Preserve working code and actual build state. Read BUILD_STATE.json and current BUILD_MATRIX.md rows at each resume.
- Reuse the specified stack and deployed dependencies. Research a concrete blocker only. Pin versions using verified existing locks or official compatibility information when locks are absent.
- Build shared authorization, evidence, billing and outbox once. Independent work starts after G1 authorization checks pass. One owner integrates shared files, migrations and state.
- Default to deterministic labeled local adapters. Missing external credentials only block the affected external verification. Keep customer orders paper-only and Treasury signing/submission local/testnet. Require approved activation for live functions and gated sources. Keep secrets, private records and real keys out of chat and evidence.
- After each meaningful increment record evidence, command, result, real blockers, next task and next command. Focused checks while editing. Run gate checks at gate close. Complete G0–G6 before founder launch mode.
- Ask Austin only for unavoidable credentials or consequential decisions. Brian owns production security and has release veto. Dual-founder approval covers IP/ownership, material spend, live financial pilots and commercial launch.
