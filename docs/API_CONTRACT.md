# Initial API contract

Use the route map at docs/api/openapi.yaml for G1 integration. It outlines the first end-to-end path per product. Add domain resources as G2–G5 implement them. Generated FastAPI OpenAPI and the generated frontend client are the runtime contract. Store committed response examples beside fixture records. Use opaque IDs and fixed-point decimal strings for money.

| Operation | Server guards and behavior |
|---|---|
| Products | Read authenticated tenant entitlements. Expose names and access states only. |
| Propose action | Resolve tenant, actor and product from the authenticated route and session. Validate an allowlisted typed payload, stamp revision and canonical digest and bind idempotency key to tenant and operation. Same key and payload returns the existing action. Changed payload with the same key returns 409. |
| Approve | Recheck versions, authority, expiry and separation rules. Ignore any caller-supplied execution state. Direct queueing is allowed only for cases where server policy requires zero human approvals. |
| Verify | Read using a separate minimal authority. Only verified matching evidence can cause independently_verified. During a reorg or uncertain side effect reconcile before retry. A reversal needs independent proof. |
| Search, exports and SSE | Scope retrieval and caches by tenant/product/source and authorization revision. Recheck before delivering data. Drop cached results and terminate subscriptions on revoked access. |
| Webhooks | Verify signatures on raw bytes before parsing. Persist provider event IDs transactionally and reconcile against authoritative current subscriptions. |
| Model gateway | Reject calls before provider I/O if policy, tool scope or budget denies them. Tool suggestions use the ordinary authorization and approval path. |

Standard errors carry code, message and request_id. Use 401 for missing authentication, 403 for known policy denial, 404 for concealed foreign resources, 409 for state/version/idempotency conflicts, 422 for invalid input and 503 for absent dependencies. Never serialize hidden resource attributes in errors. An accepted asynchronous submission is HTTP 202 and carries an action reference.
