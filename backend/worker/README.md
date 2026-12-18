# LDV Creator Network API — Worker scaffold

This is a deliberately limited, read-only first API layer.

## Implemented routes

- `GET /api/health` — checks that the D1 binding can execute a trivial query.
- `GET /api/public/projects` — returns only published, currently open project briefs and an allowlisted set of public fields.
- `OPTIONS` — narrow CORS preflight for the canonical GitHub Pages origin.

All other routes and all write methods are rejected. There is no registration, login, application submission, client intake, upload, invoice, payout, or admin API.

## Local setup

1. Create a separate Cloudflare Worker for LDV Creator Network.
2. Configure a D1 binding named `DB` in the Worker settings.
3. Set the Worker entry point to `backend/worker/worker.mjs`.
4. Use a staging database first. Do not apply the schema to a production database until security and privacy gates are signed off.
5. Run the JavaScript tests with Node.js 22:

```sh
node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs backend/worker/auth-oidc-metadata.test.mjs backend/worker/auth-token-verify-with-jwks.test.mjs backend/worker/auth-oidc-discovery-fetch.test.mjs backend/worker/auth-oauth-pkce.test.mjs backend/worker/auth-oauth-transaction-store.test.mjs
python backend/d1/schema_tests.py
```

Do not put API secrets, D1 credentials, or service tokens in static website files. D1 is accessible only through the server-side Worker binding.

## Important limitations

- This scaffold does not authenticate users because it exposes no private or write operations.
- CORS is not authentication; future private routes must validate identity and authorize every record server-side.
- Add rate limiting, abuse controls, monitoring, backups, and operational alerting before public production use.
- Deploying this code is separate from GitHub Pages. No Worker, D1 database, route, or custom domain is created by committing these files.

## Database schema checks

Run the initial schema against a temporary in-memory SQLite database and verify relational constraints. These tests do not connect to Cloudflare D1 and do not authorize a live migration or deployment.

## WorkOS AuthKit proof-of-concept

See [WORKOS-WORKER-POC.md](./WORKOS-WORKER-POC.md) for a planning-only integration and negative-test plan. It does not add routes or credentials. The GitHub Pages and default Workers hosts are cross-site, so browser cookie behavior must be resolved and tested before any login route is enabled.

No WorkOS account or application has been created. No authentication code is wired into Worker routes, and no secret, D1 migration, or Worker deployment is authorized by this plan.

## Isolated authentication utilities

The following modules are intentionally isolated from Worker routes:

- `auth-token-verify.mjs` and `auth-token-verify-with-jwks.mjs`: synthetic AuthKit-style RS256 verification against a trusted, preconfigured issuer/client and injected key resolver.
- `auth-jwks-cache.mjs`: bounded cache for signing keys from a preconfigured HTTPS URL and host allowlist.
- `auth-oidc-metadata.mjs` and `auth-oidc-discovery-fetch.mjs`: pinned issuer/JWKS metadata validation and a controlled, injected-fetcher discovery client.
- `auth-oauth-pkce.mjs`: cryptographically random state, nonce and PKCE S256 helpers plus callback validation.
- `auth-oauth-transaction-store.mjs`: server-side transaction-store contract with hashed state keys, expiry checks and one-time consumption.

All tests use synthetic values, ephemeral keys and fake fetch/storage adapters. They do not call WorkOS, access Cloudflare D1, create browser sessions, or expose private routes.

### OAuth transaction-store safety contract

The transaction helper requires an adapter with atomic `putIfAbsent(key, record)` and `consumeOnce(key)` operations. In production, these operations must be atomic across all Worker isolates (for example, a transactional compare-and-delete primitive). A process-local Map is only a test fake and is not suitable for production or distributed Worker execution.

The raw OAuth state is not persisted: its SHA-256 digest is used as the storage key. The stored record binds nonce, PKCE verifier, exact redirect URI, creation time and expiry. Callback processing consumes the record before checking expiry or callback shape, so failed and expired callbacks cannot be replayed. The helper does not implement a production adapter, token exchange, session, route, or login.

No live provider endpoint, WorkOS account, credential, D1 migration, Cloudflare deployment, domain purchase or billing operation has been used or authorized.
