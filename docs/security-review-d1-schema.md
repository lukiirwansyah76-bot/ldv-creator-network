# D1 schema security review — pre-staging findings

**Review date:** 2026-12-19  
**Scope:** static review of `backend/d1/migrations/0001_initial_schema.sql` on the Phase 1 branch.  
**Status:** review notes only. No migration was executed and no database was created.

## Decision

**Do not apply this migration to staging or production yet.** The schema is a useful broad domain draft, but role integrity and several cross-record relationships need a deliberate design before the first database is provisioned. Authentication and authorization must remain disabled until those changes and tests are complete.

## Findings to resolve before migration

### 1. Global role membership uniqueness is not enforced for NULL organizations

The current constraint `UNIQUE(user_id, organization_id, role)` does not prevent duplicate rows when `organization_id` is NULL in SQLite, because NULL values are treated as distinct for uniqueness. Global roles such as creator, reviewer, and administrator could therefore be duplicated.

**Required fix:** add a partial unique index for global memberships where `organization_id IS NULL`, and a separate unique index for organization-scoped memberships where `organization_id IS NOT NULL`. Add a migration test that attempts both duplicate cases and expects the second insert to fail.

### 2. Role-to-organization combinations are not constrained

The table permits any listed role with either a NULL or non-NULL organization. That leaves ambiguous states such as an organization-scoped administrator or a global brand role.

**Required fix:** explicitly define which roles are global and which are organization-scoped, then enforce the rule with a CHECK constraint or a normalized role model. Document who may grant each role. Never let a browser-supplied role or organization ID grant authority.

### 3. Cross-table ownership rules require server-side authorization and negative tests

Foreign keys ensure that referenced rows exist, but they do not prove that:
- a portfolio item is being changed by its creator-profile owner;
- an application is submitted by the owner of the referenced creator profile;
- a brand member belongs to the organization that owns a project;
- a campaign member or deliverable is attached to a campaign in which that creator is legitimately participating;
- a payout and invoice refer to the same organization/campaign relationship.

**Required fix:** implement deny-by-default server-side checks for every protected read and write. Add tests with at least two creators and two organizations for every tenant boundary. Consider composite foreign keys or additional constraints where they can encode a real invariant without making the model brittle.

### 4. Application eligibility is not a database invariant

The schema permits an application row to reference a draft, paused, closed, or expired project. The public listing query filters published and unexpired briefs, but that query does not protect the future application-write endpoint.

**Required fix:** the application endpoint must re-check project status, publication time, closing time, creator account/profile status, and duplicate application status inside a controlled write path. Test every ineligible state. Do not rely on hiding the Apply button.

### 5. Audit append-only triggers are not a complete tamper-proof audit system

The update/delete triggers prevent ordinary row mutation, but a database administrator or migration can still alter schema/triggers. Audit events also need a consistent event vocabulary and server-generated actor identity.

**Required fix:** keep audit writes server-side, derive actor identity from a verified session, restrict administrative access, define event types, and test that ordinary application paths cannot update or delete audit rows. Do not describe these triggers as immutable against database administrators.

### 6. Future-phase financial tables increase the initial review surface

Campaigns, agreements, invoices, and payout records are present even though payments, escrow, invoicing, and payouts are explicitly excluded from the MVP.

**Required fix:** consider moving these tables into later migrations when those features are actually approved. Until then, do not expose routes or UI for collecting funds, issuing invoices, or recording payouts.

## Follow-up implementation on the Phase 1 branch

A candidate follow-up migration, `0002_role_membership_integrity.sql`, now addresses findings 1 and 2 for the agreed Phase 1 role scope:
- Global roles: `creator`, `reviewer`, `administrator`.
- Organization-scoped roles: `brand`, `campaign_manager`.
- `finance_operator` is reserved and rejected until a later phase defines its access model.
- Partial unique indexes prevent duplicate global and organization-scoped memberships.
- Insert/update triggers reject role/scope mismatches.

A local SQLite regression suite was added at `backend/d1/tests/role_membership_constraints.py`. It covers duplicate rejection, allowed multi-organization membership, invalid scope, reserved finance role, update-time enforcement, and foreign-key integrity. These tests are configured in GitHub Actions; execution must be confirmed from a successful workflow run before calling them verified.

The original migration remains unchanged. The follow-up migration is a candidate and has **not** been applied to any database. Cross-tenant authorization, project eligibility, audit controls, and deferring financial tables remain open work.

## Follow-up implementation on the Phase 1 branch

### Role scope and uniqueness — candidate migration 0002

- Global roles: `creator`, `reviewer`, `administrator`.
- Organization-scoped roles: `brand`, `campaign_manager`.
- `finance_operator` is reserved and rejected until a later phase defines its access model.
- Partial unique indexes prevent duplicate global and organization-scoped memberships.
- Insert/update triggers reject role/scope mismatches.

### Tenant and workflow integrity — candidate migration 0003

- Project creator must have an active brand membership in the same verified organization and an active user account.
- New applications require a published, currently open project, an approved creator profile, an active user account, and an active global creator role.
- A campaign linked to a project must belong to that project's organization.
- A deliverable requires an accepted or active membership in the same campaign.

### Local regression coverage

`backend/d1/tests/role_membership_constraints.py` now applies every migration in order to an in-memory SQLite database and checks role, tenant, workflow, and foreign-key constraints. The test suite contains 26 cases. GitHub Actions is configured to run it for relevant pushes and pull requests. A passing workflow run for these latest commits has not yet been confirmed.

These triggers are defense-in-depth only. They do not authenticate a requester, do not replace server-side authorization, and do not prove that an HTTP endpoint is safe.

### Reviewer publication gate and update-path integrity — candidate migration 0004

- Adds `reviewed_by` and `reviewed_at` to project briefs.
- A project cannot be inserted or moved into the published state without an active global reviewer/administrator recorded as reviewer.
- Reassignment of an existing application rechecks creator and project eligibility.
- Campaign membership requires an approved creator profile, active account, and active global creator role.
- Adds negative tests for self-publication, ineligible campaign members, and application reassignment.

These database checks are defense in depth. The application must still derive reviewer identity from a verified session and must not accept a browser-supplied reviewer ID as authority.

### No project self-review — candidate migration 0006

- A project creator cannot be recorded as its reviewer, even if that account also has a global reviewer or administrator role.
- The rule applies on both insert and update.
- Two local regression cases cover both paths.

### Published brief re-review gate — candidate migration 0005

- Material edits to a published brief's title, summary, eligibility, deliverables, budget, or currency are rejected while it remains published.
- The brief must first move back to `review`; it can only return to `published` with a valid active reviewer recorded by the server.
- Additional local tests cover this re-review path and project-owner organization changes.

## Positive observations

- User email is case-insensitively unique.
- Account, organization, profile, project, application, and payout states use CHECK constraints.
- Budget amounts cannot be negative, and a minimum cannot exceed a maximum.
- Public project listing uses an explicit field allowlist and parameterized pagination.
- Audit events have update/delete prevention triggers.
- The migration is clearly labelled design-only and has not been applied.

## Required pre-staging acceptance tests

1. Migration applies cleanly to a disposable local D1/SQLite database with foreign keys enabled.
2. `PRAGMA foreign_key_check` returns no rows after representative synthetic fixtures are inserted.
3. Duplicate global and organization-scoped role memberships are rejected.
4. Invalid role/organization combinations are rejected.
5. Creator A cannot read or mutate Creator B's private profile, portfolio, or applications.
6. Brand A cannot read or mutate Brand B's briefs or applications.
7. A creator cannot apply to draft, paused, closed, expired, or unpublished projects.
8. A brand cannot publish its own brief without reviewer authorization.
9. Public endpoints never return private organization, creator, contact, or audit fields.
10. Account suspension/closure and consent withdrawal are enforced by protected endpoints.
11. Backup/export and restore are tested before any real user data is accepted.

## Boundary

This document does not authorize provisioning Cloudflare resources, applying migrations, enabling authentication, collecting user data, or deploying. Keep the draft PR unmerged and the existing GitHub Pages site unchanged until the owner approves the next infrastructure step.
