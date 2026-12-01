# ADR-003: Constrained AppSpec Builder (No Arbitrary Code)

**Status:** Accepted  
**Date:** 2026-12-01

## Context
Self-Building Software (OS3) must let users create internal tools safely.

## Decision
Natural language → schema-constrained AppSpec → validate → preview → test → approve → publish.  
Only allowlisted declarative components and actions. No generated Python/JS execution, no shell, no unapproved HTTP, no secret access.

## Consequences
- Dramatically smaller security surface.
- Predictable runtime behavior.
- Still delivers real configurable internal apps.
