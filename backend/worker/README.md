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
5. Run the tests with Node.js: `node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs`.

Do not put API secrets, D1 credentials, or service tokens in static website files. D1 is accessible only through the server-side Worker binding.

## Important limitations

- This scaffold does not authenticate users because it exposes no private or write operations.
- CORS is not authentication; future private routes must validate identity and authorize every record server-side.
- Add rate limiting, abuse controls, monitoring, backups, and operational alerting before public production use.
- Deploying this code is separate from GitHub Pages. No Worker, D1 database, route, or custom domain is created by committing these files.

## Database schema checks

Run the initial D1-compatible schema against a temporary in-memory SQLite database and verify relational constraints:

```sh
python backend/d1/schema_tests.py
```

GitHub Actions runs the same checks when the D1 migration or schema test files change. These tests do not connect to Cloudflare D1 and do not authorize a live migration or deployment.


## WorkOS AuthKit proof-of-concept

See [WORKOS-WORKER-POC.md](./WORKOS-WORKER-POC.md) for a planning-only integration and negative-test plan. It does not add routes or credentials. The GitHub Pages and default Workers hosts are cross-site, so browser cookie behavior must be resolved and tested before any login route is enabled.

No WorkOS account or application has been created. No authentication code, secret, D1 migration, or Worker deployment is authorized by this plan.


## Synthetic AuthKit token verification tests

The isolated `auth-token-verify.mjs` module verifies an AuthKit-style session JWT against a caller-supplied, already trusted JWKS document. It does not fetch provider metadata, perform login, create sessions, or authorize roles. Tests generate an ephemeral RSA key pair in memory and use no real WorkOS account or secrets.

Run both suites with:

```sh
node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs backend/worker/auth-oidc-metadata.test.mjs backend/worker/auth-token-verify-with-jwks.test.mjs backend/worker/auth-oidc-discovery-fetch.test.mjs backend/worker/auth-oauth-pkce.test.mjs
```

The verifier intentionally checks the exact issuer and application `client_id`, requires `sub` and `sid`, validates RS256 signature and time claims, and rejects an `aud` claim unless the caller explicitly configures the expected audience. It returns claims only; authorization must still load current internal memberships and tenant ownership from Creator Network's database.

This is an isolated test component, not wired into the Worker routes and not production-ready. Provider discovery/JWKS fetching, key rotation cache, token revocation, browser sessions, PKCE, CSRF, cookie topology and rate limiting remain unimplemented.


## Isolated JWKS resolver/cache tests

`auth-jwks-cache.mjs` resolves signing keys only from a preconfigured HTTPS JWKS URL whose hostname is explicitly allowlisted by the caller. It does not read URLs from JWT headers/claims or request data. The resolver enforces response size/content-type/status limits, rejects redirects and unsupported/private/duplicate keys, caches keys for a bounded TTL, refreshes on expiry and immediately for an unknown key ID, and fails closed when no valid key can be resolved. It never uses expired stale keys after a failed refresh.

Tests use a fake fetcher and synthetic JWK documents; they do not call WorkOS or any network endpoint. CI now runs the Worker API, synthetic JWT verifier and JWKS cache suites together:

```sh
node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs backend/worker/auth-oidc-metadata.test.mjs backend/worker/auth-token-verify-with-jwks.test.mjs backend/worker/auth-oidc-discovery-fetch.test.mjs backend/worker/auth-oauth-pkce.test.mjs
```

This remains a utility-level test only. The JWKS resolver is not wired into the token verifier or Worker routes. Trusted OIDC discovery, issuer/JWKS metadata pinning, production fetch behavior, key-rotation policy, login, sessions and authorization remain unimplemented.


## Integrated synthetic OIDC/JWKS verification

Two additional isolated modules now cover the boundary between pinned OIDC discovery metadata, the JWKS cache and AuthKit JWT verification:

- `auth-oidc-metadata.mjs` validates a discovery document's issuer against an exact configured issuer and accepts its `jwks_uri` only over HTTPS on an explicit hostname allowlist. It does not fetch discovery metadata itself.
- `auth-token-verify-with-jwks.mjs` reads only the JWT header's bounded `kid`, asks the injected resolver for that key, and delegates signature and claim validation to the existing verifier. The token cannot choose the JWKS URL or issuer.
- Tests use synthetic metadata, ephemeral RSA keys and a fake resolver. No WorkOS network calls or credentials are used.

Run all suites:

```sh
node --test backend/worker/worker.test.mjs backend/worker/auth-token-verify.test.mjs backend/worker/auth-jwks-cache.test.mjs backend/worker/auth-oidc-metadata.test.mjs backend/worker/auth-token-verify-with-jwks.test.mjs backend/worker/auth-oidc-discovery-fetch.test.mjs backend/worker/auth-oauth-pkce.test.mjs
```

These utilities are not wired into Worker routes. Live discovery fetching, trusted provider approval, domain/cookie architecture, sessions, authorization, D1 changes and deployment remain unimplemented.


## Controlled OIDC discovery fetch

`auth-oidc-discovery-fetch.mjs` adds an injected-fetcher discovery client. It accepts only a fixed HTTPS discovery URL on an explicit host allowlist, sends a GET with redirects disabled, applies an abort timeout, bounds the response body, requires JSON, validates the exact pinned issuer and validates the resulting JWKS URI against a separate HTTPS host allowlist. It returns only a selected allowlist of discovery metadata fields.

The tests use a synthetic discovery document and fake fetcher; no provider endpoint is contacted. Coverage includes URL trust, redirect/status/content type, invalid JSON, size limits, issuer/JWKS mismatch, network/timeout errors and response-field allowlisting.

The fetcher is injectable for deterministic testing. Production deployment still needs a provider-specific review of the discovery URL and issuer, runtime timeout/redirect behavior, network egress and DNS policy. The discovery client is not called by Worker routes.


## Synthetic OAuth Authorization Code + PKCE helpers

`auth-oauth-pkce.mjs` provides isolated helpers to generate cryptographically random state, nonce and PKCE verifier values; derive an S256 challenge; build an authorization request from fixed allowlisted HTTPS endpoints and redirect URI; and validate callback origin/path, state, one-time result shape and bounded authorization code. The verifier is never placed in the authorization URL. Provider error descriptions are not returned to callers.

Tests use synthetic identifiers and callback URLs. They do not contact an identity provider, persist the transaction, exchange an authorization code, create a session, or add Worker routes. The caller must store state/nonce/verifier in a short-lived, one-time, server-side transaction store and consume it atomically; these helpers alone do not provide replay protection or session security.
