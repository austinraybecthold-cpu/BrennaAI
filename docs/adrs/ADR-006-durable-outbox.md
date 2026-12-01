# ADR-006 | Transactional outbox with Celery

Write the action state, authorization decision and outbox event within a PostgreSQL transaction. Relay committed events to Celery with bounded retries and dedupe by tenant, operation and idempotency key. Use compare-and-set versions to prevent competing transitions. Retry only where the side effect is known absent or independently idempotent. After an uncertain submission, reconcile before retry or compensation. Keep workflow state in the database. Celery transports work and its acknowledgment proves delivery only.
