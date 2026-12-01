# ADR-002: Shared Evidence / Proof-of-Results Core

**Status:** Accepted  
**Date:** 2026-12-01

## Context
Both Business OS and Treasury (and later Market signals) need independent outcome verification.

## Decision
One shared Evidence + Receipt + Verifier protocol. Domain-specific verifiers plug in. Business OS customers get Proof-of-Results without buying Treasury.

## Consequences
- Consistent receipt shape and audit export.
- Clear separation: authorization → execution acknowledgment → independent verification.
- Prevents “LLM said it succeeded” as proof.
