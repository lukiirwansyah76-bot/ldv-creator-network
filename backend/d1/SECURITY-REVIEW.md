# LDV Creator Network — D1 and API Security Review

Review scope: initial D1 migration, read-only Worker scaffold, and staging deployment checklist.
Review mode: static review plus automated schema tests against temporary in-memory SQLite. No Cloudflare D1 queries, migrations, Worker deployment, or production changes were performed.

## Current safety boundary

- The Worker exposes only `GET /api/health` and `GET /api/public/projects`, plus CORS preflight.
- Write methods and unknown routes are rejected.
- No authentication, registration, applications, uploads, invoices, payouts, or admin routes exist.
- The migration is a design artifact and must not be treated as approval to launch.
- The staging database is separate from LDV Finance and WEB3 VISION.

## Findings — resolve before enabling private or write operations

### High: organization-level authorization is not implemented (design drafted; implementation pending)

The schema records organization membership and roles, but the Worker does not authenticate a caller or enforce membership against each requested record. CORS does not provide authentication. A role/scope and OIDC design proposal now exists in `backend/worker/AUTH-AUTHZ-DESIGN.md`; no provider has been selected and no auth code or private/write route has been implemented. Keep private routes and all write operations disabled until identity verification and server-side authorization tests exist for every role and organization boundary.

### Partially resolved: payout and invoice consistency

The staging migration now rejects invoice-linked payouts whose currency differs from the invoice, and rejects campaign-invoice payouts to creators who are not members of that campaign. It also prevents later invoice edits from invalidating those relationships. Automated negative tests cover these cases. Remaining: add service-layer authorization, immutable payment-provider evidence, idempotency, reconciliation, and audited state transitions before any payout workflow. The schema intentionally permits multiple creator payouts against one invoice; it does not assume a one-invoice/one-payout model.

### Resolved in staging migration: deliverable-to-campaign membership

The migration now adds a composite foreign key from `(campaign_id, creator_profile_id)` to `campaign_members`, with a negative test proving a non-member cannot submit a deliverable. This is schema-level integrity only; user authentication and authorization remain separate mandatory controls.

### Resolved in staging migration: duplicate global role membership

A partial unique index now prevents duplicate `(user_id, role)` rows when `organization_id IS NULL`. The schema test suite verifies rejection.

### Resolved in staging migration: campaign and invoice organization consistency

The migration now adds composite parent keys and foreign keys so a campaign cannot reference another organization's project and an invoice cannot reference another organization's campaign. Negative tests cover both cases.

### Medium: agreement and payout lifecycle evidence

The schema has status fields and timestamps, but does not fully enforce lifecycle pairings (for example, accepted status with acceptance actor/time, or approved/paid payout states with corresponding actor/timestamps). Define explicit transition rules, append-only audit events for sensitive transitions, and server-side authorization before these workflows are implemented.

### Medium: privacy, retention, and asset handling are not yet operational

The schema includes profile, portfolio, consent, agreement, and audit records, but there is no implemented retention/deletion workflow, upload scanning, ownership verification for asset URLs, or backup/restore evidence. Complete these controls and publish reviewed privacy/terms documents before collecting personal data.

## Read-only Worker review

Positive controls observed:
- Explicit allowlist of public project fields.
- Only published and currently open projects are selected.
- Parameterized pagination values.
- Bounded page size and offset.
- Foreign Origin values are rejected.
- Write methods and unknown routes fail closed.
- JSON responses include no-store and basic security headers.

Items to improve before public launch:
- Add request-method and route tests for all future endpoints.
- Consider stricter pagination parsing (reject non-canonical numeric forms rather than silently coercing).
- Add operational monitoring, rate limiting/abuse controls, backup and restore testing before production.
- Ensure public project content is moderated and contains no private/client data before publication.

## Authentication and authorization design

A design-only proposal is recorded in `backend/worker/AUTH-AUTHZ-DESIGN.md`. It defines the proposed visitor, creator, brand, campaign manager, reviewer, finance operator, and platform administrator scopes; tenant-isolation rules; identity/session validation requirements; route policy; negative test requirements; and decisions still requiring approval. It does not select an identity provider or implement authentication/authorization.

## Automated schema tests

A new GitHub Actions workflow (`D1 schema integrity tests`) applies the migration to a temporary in-memory SQLite database and checks global-role uniqueness, cross-organization references, deliverable membership, payout currency, payout campaign membership, multiple payouts per invoice, and invoice updates that would invalidate payouts. This is not a live Cloudflare D1 test and does not certify authentication or operational security.

## Required gates before first staging migration/deployment

1. Review the corrected relational model and inspect the completed schema-test run.
2. Confirm D1-specific compatibility for the migration and trigger syntax.
3. Complete authentication and organization-level authorization design before adding private/write routes.
4. Define privacy retention/deletion, upload scanning, backups/restore, monitoring, and abuse controls.
5. Define audited payment lifecycle, idempotency, reconciliation, and service-layer authorization before any money workflow.
6. Confirm Cloudflare account and plan limits; run a Worker dry-run and review bindings.
7. Obtain explicit approval before applying the migration to the staging D1 database or deploying the Worker.

## Review conclusion

The current read-only Worker is a reasonable isolated scaffold, but the database model is not yet ready for creator onboarding, client intake, deliverables, contracts, or money movement. Keep the public informational website separate and keep all application/write/payment capabilities disabled until the listed gates pass.

This document records static findings only; it does not certify the system as secure or production-ready.

## OAuth transaction storage — staging candidate only

- The D1 adapter uses AES-256-GCM encrypted payloads and atomic insert-if-absent / delete-returning operations. Local Wrangler integration tests cover encryption at rest, duplicate insert protection, concurrent one-time consumption, and bounded expired-row cleanup.
- CI run 50263814594 passed 78 unit tests and 1 local Wrangler/D1 integration test. The migration was validated against a local database configured with a dummy database ID, not the provisioned remote staging D1.
- Expired transaction cleanup is implemented as a bounded adapter method (maximum 1,000 rows per call), but no scheduled job or public cleanup endpoint exists.
- Key lifecycle remains an open gate: the adapter currently has one key and no key-version/dual-decrypt support. Before live use, rehearse a stop-issuance, drain-or-purge, verify-empty, rotate-secret procedure; otherwise implement versioned encryption and dual-key migration first.
- These tests do not certify remote D1 concurrency, secret storage, live WorkOS integration, browser sessions, or production security. Do not apply migration 0002, create secrets, wire auth routes, or deploy without explicit approval.


### Key-versioned OAuth transaction encryption — staging code only

- Each transaction row stores a non-secret `key_id`; AES-256-GCM uses the active server-configured key.
- The adapter accepts 1–5 keys and an active key ID. New writes use the active key; reads use the row's stored ID. Missing/retired IDs fail closed.
- Rotation: add the new key, switch active ID, retain old keys while rows reference them, and remove an old key only after privileged verification that no rows reference it or after separately reviewed re-encryption.
- Migration 0002 remains a draft. Tests use ephemeral synthetic keys only. No Cloudflare secret, remote migration, or deployment was performed.

- Rotation tests cover old-key reads during active-key switch, new writes under the active key, unknown key IDs, malformed rings, and key-ring size bounds.
