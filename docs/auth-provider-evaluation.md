# Authentication provider evaluation — Phase 1

**Status:** candidate selected for a local/staging spike; not approved for production.
**Decision owner:** LDV project owner.
**Decision date:** 2026-12-19.

## Recommendation

Prototype **Better Auth with its native Cloudflare D1 support** first. This is the lowest-friction candidate for the current Worker + D1 architecture because it can use the existing server-side D1 binding rather than introducing a second identity/database platform.

This is a technical candidate, not a final production approval. Do not create a D1 database, install packages in production, add secrets, or deploy from this document.

## Evidence checked

- Better Auth's current release notes describe Cloudflare D1 as a first-class database option and say its D1 dialect uses the native API and `batch()` for atomicity because D1 does not support interactive transactions: https://better-auth.com/blog/1-5
- Better Auth's Cloudflare guide documents Node.js compatibility requirements, Worker secret handling, and using `CF-Connecting-IP` for client IP detection/rate-limit identity: https://github.com/better-auth/better-auth/blob/main/docs/content/docs/guides/cloudflare.mdx
- Supabase is a credible managed alternative. Its current pricing page lists a Free plan with 50,000 monthly active users and a 500 MB database, but free projects pause after one week of inactivity; Pro starts at $25/month: https://supabase.com/pricing
- Supabase Auth supports email/password, magic link, OTP, social sign-in, and MFA features; it is closely integrated with Supabase Postgres and RLS: https://supabase.com/docs/guides/auth

## Why Better Auth is the first prototype

1. Retains the existing Cloudflare Worker + D1 architecture.
2. Avoids duplicating user identity across a second database during the MVP.
3. Keeps authentication secrets server-side in Worker secret bindings.
4. Allows the application to map the provider's stable user ID to the platform's own `users` and `role_memberships` records.
5. Keeps a path open to move identity providers later if export, recovery, deliverability, or operational needs make that necessary.

## Mandatory prototype gates

Before adding protected routes:

- Confirm the exact compatible package versions and lock them.
- Configure `nodejs_compat` and the current compatibility date according to the official guide.
- Ensure the auth instance is created in a Worker-safe request lifecycle; do not retain unsupported database connections across requests.
- Configure IP extraction from `CF-Connecting-IP`; do not rely on absent `X-Forwarded-For`.
- Keep `BETTER_AUTH_SECRET` in a Worker secret binding only. Never commit secrets or put them in static site JavaScript.
- Verify email verification and account recovery using a controlled test inbox.
- Verify cookie domain, Secure, HttpOnly, SameSite, CSRF/origin checks, session expiry, logout, and session revocation.
- Verify D1 schema generation/migrations in an isolated disposable test database only.
- Test D1 batch behavior and rollback assumptions; do not assume interactive transaction semantics.
- Test rate limits, brute-force protections, suspended-account handling, and admin MFA.
- Confirm data export, account deletion, privacy notice, retention, and backup/restore behavior.

## Required negative tests

- Anonymous request cannot reach any protected handler.
- A creator cannot read or mutate another creator's profile or applications.
- A brand member cannot read or mutate another organization's briefs or applications.
- A client-supplied role, user ID, creator ID, or organization ID never grants access.
- Suspended and closed accounts cannot perform authenticated actions.
- Reviewer cannot grant administrator access; admin role changes require MFA and audit.
- Invalid session, expired session, forged cookie, wrong origin, and CSRF attempt fail closed.
- Secrets, session tokens, and private user data never appear in logs or public responses.

## Alternatives and exit criteria

Choose managed Supabase Auth instead if the prototype shows that email delivery, recovery, session handling, MFA, export, or operational maintenance cannot be made reliable with the Worker-native approach. Re-evaluate if a separate managed Postgres/auth service becomes strategically preferable.

No provider is considered production-ready until all prototype gates pass and the owner approves the architecture. Public registration stays disabled until staging authorization tests pass.
