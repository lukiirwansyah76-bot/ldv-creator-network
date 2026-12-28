# D1 schema — development notes

This directory contains a **candidate schema only**. No remote Cloudflare D1 database has been created or modified.

## Migration order

1. `migrations/0001_initial_schema.sql` — initial domain tables and indexes.
2. `migrations/0002_role_membership_integrity.sql` — Phase 1 role scope and uniqueness.
3. `migrations/0003_tenant_workflow_integrity.sql` — project ownership, application eligibility, campaign/project organization matching, and deliverable membership constraints.
4. `migrations/0004_reviewer_and_update_integrity.sql` — reviewer-gated publication, application reassignment checks, and campaign-member eligibility.
5. `migrations/0005_published_brief_review_gate.sql` — requires a published brief to return to review before material content or budget changes.
6. `migrations/0006_no_project_self_review.sql` — prevents a project creator from recording themselves as reviewer.

These migrations are not production-ready and must not be applied to production.

## Local regression tests

From the repository root:

```sh
python3 -m unittest backend/d1/tests/role_membership_constraints.py
```

The test suite uses Python's built-in SQLite module and an in-memory database. It applies all SQL migrations in filename order and inserts synthetic users, organizations, roles, projects, profiles, campaigns, and applications. It does not connect to Cloudflare or create persistent data.

GitHub Actions runs the Worker, Pages Functions, authorization-policy, and local SQLite schema suites when relevant files change. Confirm a successful workflow run for the exact latest commit before treating changes as verified.

## Important security boundary

Database triggers are defense-in-depth constraints, not authentication or authorization. Every future protected endpoint must:
- derive user identity from a verified server-side session;
- check account status and active role membership on every request;
- scope every private query and mutation to the verified user's creator profile or organization;
- reject client-supplied user IDs, role names, organization IDs, or ownership claims as proof of authority;
- return only explicitly allowlisted fields;
- write audit events server-side.

The current project has no registration, login, protected profile, application submission, campaign, deliverable, invoice, or payout API. Do not enable those flows until auth architecture, cross-tenant negative tests, privacy and deletion flows, backup/restore, and staging review are complete.
