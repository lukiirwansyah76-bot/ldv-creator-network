# LDV Creator Network — D1 and API Security Review

Review scope: initial D1 migration, read-only Worker scaffold, and staging deployment checklist.
Review mode: static review only. No D1 queries, migrations, deployment, or production changes were performed.

## Current safety boundary

- The Worker exposes only `GET /api/health` and `GET /api/public/projects`, plus CORS preflight.
- Write methods and unknown routes are rejected.
- No authentication, registration, applications, uploads, invoices, payouts, or admin routes exist.
- The migration is a design artifact and must not be treated as approval to launch.
- The staging database is separate from LDV Finance and WEB3 VISION.

## Findings — resolve before enabling private or write operations

### High: organization-level authorization is not implemented

The schema records organization membership and roles, but the Worker does not authenticate a caller or enforce membership against each requested record. CORS does not provide authentication. Keep private routes and all write operations disabled until identity verification and server-side authorization tests exist for every role and organization boundary.

### High: payout and invoice consistency needs stronger integrity rules

`payout_records` references a creator profile and optionally an invoice, but the schema does not ensure that the invoice currency matches the payout currency, or that a creator receiving a campaign-related payout belongs to that campaign. Add database constraints/triggers and service-layer checks before implementing payout workflows. Do not treat a database status field as proof that money was transferred.

### High: deliverable-to-campaign membership is not enforced

`deliverables` independently references a campaign and creator profile. It does not currently require that the creator is a member of that same campaign. Add a composite foreign key to `campaign_members(campaign_id, creator_profile_id)` (or an equivalent enforced relation) before accepting deliverable submissions.

### Medium: global role membership can be duplicated

The unique constraint on `(user_id, organization_id, role)` does not prevent duplicate rows when `organization_id` is NULL under SQLite NULL uniqueness semantics. Add a partial unique index for global memberships where `organization_id IS NULL`.

### Medium: campaign and invoice organization consistency

A campaign's optional project reference is not constrained to the same organization as the campaign. An invoice's optional campaign reference is likewise not constrained to the invoice's organization. Add composite unique keys and foreign keys (or equivalent triggers) so cross-organization references cannot be stored accidentally.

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

## Required gates before first staging migration/deployment

1. Approve the corrected relational model and constraints.
2. Add schema-level tests that apply the migration to a clean SQLite/D1-compatible database and verify expected constraints.
3. Add negative tests for cross-organization references, non-members submitting deliverables, duplicate global roles, and payout currency/member mismatches.
4. Complete authentication and authorization design before adding private/write routes.
5. Confirm Cloudflare account, plan limits, backup/export and deletion procedures.
6. Run a Worker dry-run and review bindings.
7. Obtain explicit approval before applying the migration to the staging D1 database or deploying the Worker.

## Review conclusion

The current read-only Worker is a reasonable isolated scaffold, but the database model is not yet ready for creator onboarding, client intake, deliverables, contracts, or money movement. Keep the public informational website separate and keep all application/write/payment capabilities disabled until the listed gates pass.

This document records static findings only; it does not certify the system as secure or production-ready.
