# D1 backend foundation

This directory contains a **draft schema only** for LDV Creator Network.

- Database provider recommendation: Cloudflare Workers + D1, using a separate database from any other LDV project.
- The migration is not deployed or executed.
- No live database, Worker API, authentication, registration, uploads, applications, or payments have been enabled.
- Do not apply this migration until the authorization model, authentication provider, privacy/retention rules, backup strategy, and role-isolation tests are reviewed.
- Never expose D1 credentials or privileged Worker bindings in browser JavaScript.
- Use parameterized SQL, server-side authorization, rate limits, and audit events for privileged transitions.

## Planned migration

`migrations/0001_initial_schema.sql` defines the first-pass entities and indexes from the platform data-model blueprint. It is a starting point for review, not a production-ready security boundary. D1 does not provide row-level security equivalent to PostgreSQL RLS; enforce record ownership and role scope in the Worker API for every request.
