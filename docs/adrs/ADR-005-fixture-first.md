# ADR-005 | Deterministic local providers

Define provider contracts once and run identical conformance assertions for fixtures and sandbox adapters where supported. Use a fixed test clock, recorded source labels and explicit provider modes. Deny real network calls from the fixture profile. Missing credentials remain provider verification blockers. Approval and authorization are enforced equally in fixture and external adapter paths.
