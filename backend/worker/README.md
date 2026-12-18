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
node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs backend/worker/auth-oidc-metadata.test.mjs backend/worker/auth-token-verify-with-jwks.test.mjs backend/worker/auth-oidc-discovery-fetch.test.mjs backend/worker/auth-oauth-pkce.test.mjs backend/worker/auth-oauth-transaction-store.test.mjs backend/worker/auth-d1-transaction-store.test.mjs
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
- `auth-oauth-transaction-store.mjs`: adapter-neutral transaction contract with hashed state keys, expiry checks and one-time consumption.
- `auth-d1-transaction-store.mjs`: D1 adapter using atomic insert-if-absent and delete-returning statements, with AES-256-GCM encrypted transaction payloads.

All tests use synthetic values, ephemeral keys and fake fetch/storage adapters. They do not call WorkOS, access Cloudflare D1, create browser sessions, or expose private routes.

### OAuth transaction-store safety contract

The generic helper requires `putIfAbsent(key, record)` and `consumeOnce(key)`. The D1 adapter implements these using single SQL statements: `INSERT ... ON CONFLICT DO NOTHING RETURNING` and `DELETE ... RETURNING`. Cloudflare documents conditional `... RETURNING` statements as the atomic approach for single-use tokens and job claims. The D1 adapter encrypts the nonce, PKCE verifier, redirect URI and timestamps with AES-256-GCM before persistence. It also exposes a bounded `deleteExpired(now, limit)` maintenance operation (maximum 1,000 rows per call); this is not scheduled or exposed as a public route and must only be invoked by a separately authorized maintenance job. It requires a server-side `OAUTH_TRANSACTION_ENCRYPTION_KEY` secret containing a base64-encoded 32-byte key; no key is included in the repository.

`backend/d1/migrations/0002_oauth_transactions.sql` is a draft only. It has NOT been applied to the remote staging database. The D1 adapter tests use a fake binding, not Cloudflare's live D1 runtime; a local Wrangler/D1 compatibility test and a remote staging test must pass before activation. No production adapter is wired to Worker routes, and no login is enabled.

No live provider endpoint, WorkOS account, credential, D1 migration, Cloudflare deployment, domain purchase or billing operation has been used or authorized.
