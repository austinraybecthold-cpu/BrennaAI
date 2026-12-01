# ADR-001: Three Independent Subscriptions

**Status:** Accepted  
**Date:** 2026-12-01

## Context
Need to sell Market, Treasury, and Business OS independently while sharing one customer identity and billing portal.

## Decision
Use three independent Stripe subscriptions under one billing customer. Separate invoices by default. Optional percentage discount across all three is a pricing rule, not a fourth product.

## Consequences
- Cancellation of one service does not affect the others.
- Entitlement checks are per-product.
- Billing UI shows combined estimate + separate renewal dates.
- Slightly more complex webhook handling (acceptable).
