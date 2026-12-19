# Phase 1 server authorization design

**Status:** policy helper prototype only; no protected route is enabled.
**Production approval:** not granted.
**Last updated:** 2026-12-19.

## 1. Trust boundary

Every protected Pages Function must receive its principal from server-side authentication middleware after verifying a live session. The browser must never be allowed to establish identity or privileges by sending `user_id`, `role`, `creator_profile_id`, `organization_id`, `reviewed_by`, or similar fields.

The intended middleware contract is:

1. Read the session cookie using the selected authentication provider.
2. Validate signature/token, expiry, revocation, and session-to-user binding with the provider's server API.
3. Load the platform user by the provider's stable subject ID.
4. Require `users.account_status = 'active'` and a verified email.
5. Load current active `role_memberships` from D1 on each request (or use a rigorously bounded cache with immediate revocation strategy).
6. Populate `context.data.principal` with `authenticated: true`, `userId`, `accountStatus`, `emailVerifiedAt`, and normalized active role memberships.
7. Never copy identity, role, or tenant claims from request body, query parameters, or arbitrary headers.

The helper in `functions/_shared/authorization.js` consumes only `context.data.principal`, rejects missing/invalid/inactive principals, validates role scope, and exposes small policy predicates. It does not verify cookies, sessions, CSRF, origin, or provider tokens. It is deliberately not wired to any route until real middleware exists.

## 2. Authorization policy

- Creator private data: require active global `creator` role and match `creator_profiles.owner_user_id` to the authenticated `principal.userId`.
- Brand organization data: require active `brand` membership for the exact organization ID being queried.
- Reviewer moderation: require active global `reviewer` role. Moderation actions must record actor identity and reason in server-written audit events.
- Administrator support: require active global `administrator` role, MFA for privileged operations, explicit reason, and audit event. Do not expose payout or payment-card secrets.
- Unknown roles, invalid role scopes, suspended/closed accounts, unverified email, missing session, and missing membership fail closed.

## 3. Required query scoping

Never fetch a private row by object ID alone and then trust the caller. Put the tenant/owner condition in the SQL query itself.

Examples (bind all values; examples only, not implemented endpoints):

```sql
-- Creator's own profile
SELECT id, public_name, country_code, bio, primary_language, profile_status
FROM creator_profiles
WHERE id = ?1 AND owner_user_id = ?2;

-- Creator's own applications
SELECT a.id, a.project_id, a.status, a.created_at
FROM project_applications a
JOIN creator_profiles cp ON cp.id = a.creator_profile_id
WHERE cp.owner_user_id = ?1;

-- Brand's projects within one verified organization
SELECT p.id, p.title, p.summary, p.status, p.created_at
FROM project_briefs p
JOIN organizations o ON o.id = p.organization_id
JOIN role_memberships rm ON rm.organization_id = o.id
WHERE p.organization_id = ?1
  AND rm.user_id = ?2
  AND rm.role = 'brand'
  AND rm.status = 'active'
  AND o.status = 'verified';
```

The organization ID in these examples must be checked against the authenticated principal's active membership before query execution; it is a requested resource selector, not proof of access. For reviewer queues, select only moderation fields and apply reviewer authorization before querying.

## 4. Endpoint release map

| Endpoint group | Required identity/policy | Current status |
|---|---|---|
| `GET /api/health` | None; generic service health only | Read-only scaffold |
| `GET /api/public/projects` | None; published-field allowlist | Read-only scaffold |
| Creator profile read/write | Verified session + own creator profile | Not implemented |
| Portfolio read/write | Verified session + own profile; rights confirmation | Not implemented |
| Brand organization/project draft | Verified session + exact active brand membership | Not implemented |
| Project submission/review/publication | Reviewer role; brand cannot self-publish | Not implemented |
| Creator applications | Verified creator session + own profile + open published project | Not implemented |
| Campaign/deliverables | Exact organization and accepted campaign membership | Not implemented |
| Role administration | Admin MFA + server audit + restricted workflow | Not implemented |
| Billing, invoices, payouts | Deferred; finance role disabled in Phase 1 | Not implemented |

## 5. Mandatory negative tests before routes exist

- Anonymous, expired, revoked, forged, and wrong-origin sessions fail closed.
- Request body/query/header spoofing cannot create a principal or alter roles.
- Creator A cannot read or mutate Creator B's profile, portfolio, or applications.
- Brand A cannot read or mutate Brand B's organization, project drafts, or applications.
- A brand cannot publish its own project or choose the reviewer identity.
- Suspended, closed, unverified, or role-revoked accounts lose access immediately.
- Reviewer cannot grant administrator role; administrator privilege changes require MFA and audit.
- Admin support access is reason-coded and audited.
- SQL queries bind all values, scope by owner/organization, and return explicit field allowlists.
- CSRF, Origin/Host validation, rate limits, input size limits, and generic error handling are tested.

## 6. Current implementation boundary

`functions/_shared/authorization.js` is a small policy helper and has isolated unit tests. It is not authentication middleware and must not be treated as security enforcement on its own. There is no protected route, signup, login, profile, application, or payment handler in this branch. The helper must only be used after a future middleware has independently verified the provider session and loaded fresh D1 role memberships.

No D1 migration, Cloudflare resource, secret, deployment, or public website change is authorized by this document.
