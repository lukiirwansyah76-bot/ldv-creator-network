# WorkOS AuthKit × Cloudflare Worker — Proof-of-Concept Plan

Status: planning only. No WorkOS account, credentials, application, callback URL, route, cookie, D1 table, or Worker deployment has been created. WorkOS remains an unapproved candidate.

## 1. Purpose and scope

Prove that a Cloudflare Worker can securely complete an AuthKit authorization-code flow, validate a session token, and fail closed under negative tests. This proof-of-concept must not enable public registration or any Creator Network private/write API.

The first POC must use synthetic test keys/tokens and mocked provider responses. A later vendor sandbox test requires explicit approval to create a WorkOS test environment and configure non-production secrets.

## 2. Existing architecture constraints

- Public informational website currently runs on GitHub Pages at `https://lukiirwansyah76-bot.github.io/ldv-creator-network/`.
- API scaffold is a separate Cloudflare Worker with a D1 binding and currently only read-only public routes.
- The GitHub Pages host and default `workers.dev` host are different sites. Browser cookies set by the Worker may be treated as third-party cookies when the static site calls the API. CORS alone does not make cookies work or make a request authenticated.
- Do not use localStorage/sessionStorage for access or refresh tokens.
- Before browser login can be approved, decide on a same-site custom domain/BFF topology or document and test a supported alternative. Do not assume a custom domain is already owned or configured, and do not purchase one as part of this POC.

## 3. Proposed flow to test

1. Browser navigates top-level to Worker `/auth/login` (not a cross-site background fetch).
2. Worker generates cryptographically random `state`, `nonce`, and PKCE `code_verifier`; stores the short-lived transaction server-side or in an integrity-protected, short-lived HttpOnly cookie. Never put the verifier in a URL.
3. Worker redirects to WorkOS authorization URL using Authorization Code + PKCE S256 and the exact registered callback URI.
4. WorkOS redirects to Worker `/auth/callback` with `code` and `state`.
5. Worker verifies state, retrieves the matching one-time verifier, and exchanges the authorization code at the WorkOS authenticate endpoint. The exchange returns user data, access token, and refresh token. A confidential Worker client keeps any client secret in Cloudflare secrets, never in Git or browser code.
6. Worker validates the access token using the environment's trusted OIDC discovery metadata and JWKS. Validate signature, explicit algorithm allowlist, exact configured issuer, expiry, not-before, subject, and exact `client_id`. AuthKit's default session access token has no `aud` claim; do not silently skip application binding.
7. Worker resolves (issuer, subject) to an internal Creator Network user and loads current active memberships from Creator Network's own database. WorkOS organization/role claims are not a substitute for internal tenant authorization.
8. Worker creates an application session and returns only a session cookie or opaque session handle. No access/refresh token is returned to browser JavaScript.
9. Logout revokes/deletes the application session and redirects through the provider logout endpoint using the validated session ID where required.

The exact storage design for PKCE transactions, refresh-token rotation and application sessions must be selected before any real integration. Do not store raw refresh tokens in ordinary D1 columns. Any encrypted persistence design needs a separately reviewed key-management, rotation, replay and recovery plan.

## 4. Critical token-validation rules

WorkOS documentation states:
- OIDC discovery for an application is available at `https://api.workos.com/user_management/<clientId>/.well-known/openid-configuration`; use the trusted configured discovery document for the expected issuer and JWKS URI.
- In default issuer mode, validate the exact issuer from metadata. Legacy/alternate issuer modes need their explicitly configured expected issuer; never derive the expected issuer from an unverified token.
- AuthKit session tokens include `sub`, `sid`, `iss`, `client_id`, `exp`, `iat`, and may include organization context.
- AuthKit session tokens do not include `aud` by default; compare `client_id` with the expected application ID or deliberately configure and validate an audience claim.
- Tokens do not contain a built-in `amr`, `acr`, or MFA-completion claim. `auth_time` is not proof that MFA was completed.

Sources: WorkOS Sessions and Access Token docs linked from this repository's authentication design document.

## 5. Worker implementation shape — not yet implemented

Keep authentication as an isolated module with no route registration initially:
- configuration parser that rejects missing/invalid expected issuer, client ID, callback URI and JWKS metadata;
- state/nonce/PKCE transaction helpers using Web Crypto;
- JWT verification adapter using a maintained JOSE implementation compatible with Workers, or a separately reviewed Web Crypto implementation;
- session cookie serializer/parser with strict flags and size limits;
- session repository interface, initially backed by an in-memory test fake;
- identity resolver interface, initially backed by a deterministic test fake;
- no generic admin bypass and no authorization based on caller-provided role or organization IDs.

Do not add `/auth/*` routes to the current Worker until the domain/cookie design, provider approval, secret handling and test plan are approved.

## 6. Required automated test matrix

### Login transaction
- state and nonce are unpredictable and unique;
- PKCE uses S256 and verifier is never exposed in the authorization URL;
- callback rejects missing, mismatched, expired, replayed or already-consumed state;
- callback rejects missing code and provider error responses safely;
- redirect URI is fixed from configuration, not copied from request parameters.

### Token verification
- valid signature and expected claims accepted;
- wrong signature, unsupported algorithm, wrong issuer, wrong client_id, expired token, future not-before, missing subject, malformed JWT and unknown key ID rejected;
- JWKS refresh handles key rotation;
- JWKS network failure and malformed discovery metadata fail closed;
- never accept an issuer/JWKS URL supplied by an unverified token.

### Session and browser security
- cookies are Secure, HttpOnly, Path-scoped and SameSite according to the approved topology;
- state-changing requests require CSRF protection;
- logout clears the local session and terminates provider session;
- refresh-token rotation is single-use and concurrent refresh races cannot restore an old token;
- no token appears in localStorage, sessionStorage, URLs, logs, error messages or analytics;
- cross-site browser tests explicitly cover GitHub Pages origin calling the Worker and third-party-cookie restrictions.

### Identity and authorization
- same issuer + subject maps to one internal user;
- same email with different subjects does not auto-merge identities;
- suspended user and revoked membership are denied;
- token role/org claims cannot override database membership;
- all tenant and resource checks remain server-side.

## 7. Go/no-go gates

No live provider test until LDV explicitly approves creation of a non-production WorkOS environment and storage of its secrets in Cloudflare's secret store.

No public login route until:
- provider and DPA/data-transfer review approved;
- same-site browser/session topology proven on Android Chrome and desktop browsers;
- refresh/session storage and revocation design independently reviewed;
- all negative tests pass;
- privacy notice and account deletion flow are ready;
- separate staging D1 migration and Worker deployment receive explicit approval.

No production account, billing, custom-domain purchase, D1 migration, Worker deployment, public signup, application, upload, invoice or payout is authorized by this document.


## 8. Synthetic JWT verifier implemented (isolated)

An isolated Web Crypto verifier and Node test suite now exist:
- `auth-token-verify.mjs` verifies RS256 signature against an explicitly supplied trusted JWKS, exact issuer, exact `client_id`, subject/session identifiers, expiry, optional not-before/issued-at, and optional configured audience.
- `auth-token-verify.test.mjs` generates an ephemeral RSA key pair locally and tests valid tokens, tampering, unknown key IDs, wrong issuer/client, expiry, future not-before, missing claims, unsupported algorithm, malformed/oversized input, audience handling and incomplete configuration.
- The verifier does not fetch remote metadata/JWKS, create sessions, authorize roles, or register routes. Embedded role/organization claims are not permission grants.
- This test does not use a real WorkOS account, credentials, network calls, Cloudflare D1 or a deployed Worker.

The test suite is wired into GitHub Actions. Passing these tests is only unit-level evidence; it does not certify the full WorkOS integration or production security.


## 9. Isolated JWKS resolver/cache tests (implemented)

A separate `auth-jwks-cache.mjs` utility and synthetic test suite now exist:
- Accepts only a preconfigured HTTPS JWKS URL whose hostname is in an explicit allowlist; never derives a URL from a token or request.
- Rejects redirects, non-200 responses, unexpected content types, oversized documents, malformed/empty key sets, duplicate key IDs, non-RSA/non-RS256/non-signing keys and private-key material.
- Uses a bounded TTL cache; known keys in a fresh cache avoid network calls; expired cache refreshes; an unknown `kid` triggers an immediate refresh to discover rotation.
- Fails closed if refresh fails and no fresh matching key is already available. Expired stale keys are never used after a failed refresh.
- Coalesces concurrent refreshes into one in-flight request.

Tests use only an injected fake fetcher and synthetic JWK payloads. They cover first fetch, cache hit, TTL expiry, key rotation, unknown key, network failure with fresh/stale cache, URL allowlisting, redirects/status/content type, malformed/duplicate/unsupported keys, size limits and invalid configuration.

The suite is wired into GitHub Actions alongside the Worker API and synthetic JWT verifier tests. It is not connected to the JWT verifier or any Worker route. No provider discovery request, WorkOS account, credential, D1 migration or deployment is involved.

Before any live integration, the configured JWKS URL must come from a separately validated, pinned OIDC discovery document for the approved issuer/client. Discovery itself, redirect/DNS/network policy, operational refresh behavior and production key-rotation assumptions remain open review items.


## 10. Synthetic OIDC metadata and end-to-end verifier composition tests

Two more isolated modules and their test suites now cover the composition boundary:
- `auth-oidc-metadata.mjs` checks that discovery metadata contains the exact issuer pinned in configuration and that `jwks_uri` is HTTPS on an explicitly allowed host. It rejects mismatched issuers, untrusted hosts, HTTP, credentials, query strings and fragments. It performs no discovery network request.
- `auth-token-verify-with-jwks.mjs` extracts only a bounded `kid` from the unverified JWT header, obtains that key from the injected resolver, then delegates cryptographic signature and claims checks to the existing verifier. JWT data cannot select an issuer or JWKS URL.
- Tests use synthetic discovery metadata, an ephemeral RSA key pair and a fake resolver. They verify valid composition, unknown key rejection, unsupported algorithm rejection, issuer/client/expiry enforcement and missing configuration.
- Both suites are wired into GitHub Actions with the existing Worker, token-verifier and JWKS-cache suites.

This is still synthetic integration testing, not a live WorkOS connection. Discovery HTTP fetching, issuer/client approval, routes, sessions, role/tenant authorization, D1 migrations and deployment remain out of scope.


## 11. Controlled OIDC discovery fetch (synthetic tests)

Added `auth-oidc-discovery-fetch.mjs` with an injected fetcher. The discovery endpoint is fixed in trusted configuration and must be HTTPS on an explicit host allowlist. Requests use GET, `redirect: "error"`, an abort timeout, a strict response-size ceiling and JSON content-type/status checks. The returned document is validated against the exact configured issuer; its JWKS URI is independently checked against an HTTPS hostname allowlist. Only selected metadata fields are returned.

The synthetic tests cover fixed URL use, URL allowlisting, redirects, non-200 responses, content type, malformed/oversized JSON, issuer and JWKS host mismatch, simulated network outage/timeout, missing configuration and response-field allowlisting. CI includes this suite.

No actual WorkOS endpoint is contacted. No provider-specific discovery URL is approved, and this fetcher is not wired into the Worker or token-verification flow. Before live use, review the exact issuer/discovery URL from provider documentation and validate production DNS/egress/redirect/timeout behavior. No login, sessions, D1 change or deployment has occurred.
 

## 12. Synthetic OAuth Authorization Code + PKCE helpers

Added `auth-oauth-pkce.mjs` and its test suite. It generates 256-bit random state, nonce and verifier values using Web Crypto, derives the S256 challenge, builds a request against fixed allowlisted HTTPS endpoints, and validates callback origin/path, state, parameter uniqueness and result shape. The PKCE verifier is never included in the authorization URL. Provider error descriptions are intentionally not surfaced.

The test suite uses synthetic values only. The helpers do not store or atomically consume transactions, exchange codes, validate an ID token, create sessions, add routes or authorize accounts. A real implementation must use a short-lived server-side transaction store with atomic one-time consumption, bind the stored verifier/nonce to the same state, and add expiry/replay tests before any provider integration.


## 13. Synthetic OAuth transaction store and replay protection

Added `auth-oauth-transaction-store.mjs` and a dedicated test suite.

- The storage interface requires `putIfAbsent(key, record)` and `consumeOnce(key)`; production adapters must guarantee both operations atomically across all Worker isolates.
- The raw state is hashed with SHA-256 for the storage key. The short-lived record binds the nonce, PKCE verifier, redirect URI, creation time and expiry.
- Callback processing atomically consumes the record before checking expiry, callback parameters or provider result. Expired, malformed and provider-error callbacks burn the transaction and cannot be retried.
- Tests use an in-memory fake adapter only. They cover expiry boundaries, malformed/duplicate/unknown state, replay, concurrent consumption, concurrent insert, redirect URI binding and safe provider errors.

This is an adapter contract and unit-tested helper, not a production persistence implementation. A JavaScript Map is not safe across Worker isolates or deployments. Before real login, select and review a shared atomic store (including its consistency, TTL, availability and abuse characteristics), then test it under the Cloudflare runtime. No D1 migration or route has been added.


## 14. D1 transaction-store candidate

Compared Cloudflare D1 with SQLite-backed Durable Objects for the short-lived OAuth transaction record. The current candidate is the already-provisioned, dedicated Creator Network staging D1 database; no additional storage product or namespace is required.

Cloudflare documents single-statement conditional `... RETURNING` operations for atomic single-use token consumption and job claims. The adapter uses:

- `INSERT ... ON CONFLICT(state_hash) DO NOTHING RETURNING state_hash` for insert-if-absent.
- `DELETE ... WHERE state_hash = ? RETURNING iv, ciphertext` for atomic consume-once.
- SHA-256 state hash as the primary key; raw state is not persisted.
- AES-256-GCM encryption for nonce, PKCE verifier, redirect URI and transaction timestamps. The encryption key is a server-side Worker secret, never committed.
- A separate draft migration `backend/d1/migrations/0002_oauth_transactions.sql` with expiry index.

The Durable Objects alternative also provides transactional, strongly consistent SQLite storage, but introduces another namespace/binding and per-object design. It remains a valid alternative if later requirements need per-transaction coordination beyond D1's single-statement atomic operations.

**Validation boundary:** current adapter tests use a fake D1 binding. They do not certify Cloudflare's actual D1 runtime, schema deployment, secret configuration, or concurrency behavior remotely. Next gates are local Wrangler D1 compatibility tests, then an explicitly approved remote staging-only schema and concurrency test. The draft migration is not applied, adapter is not wired into Worker routes, and no login is active. No WorkOS account, secret, live endpoint, or deployment has been created.

### 15. Local D1 runtime validation and expiry maintenance

The D1 adapter now has a local-only Wrangler integration harness:
- wrangler.d1-test.toml uses a dummy database ID and local state only; it does not point at the provisioned staging database.
- auth-d1-transaction-store.integration-worker.mjs exposes test-only put, consume, inspect and cleanup operations. It is not the production Worker entry point and must never be deployed.
- auth-d1-transaction-store.integration.test.mjs runs Wrangler locally and verifies AES-GCM ciphertext is not plaintext, duplicate inserts do not overwrite, concurrent consumers yield exactly one record, consumed rows disappear, and expired rows are deleted while live rows remain.
- CI validates migration 0002 using the dummy-ID local D1 database, then runs the local Wrangler Worker integration test.

Latest recorded CI run: 78 unit tests pass, plus 1 local Wrangler/D1 integration test; migration validation and integration step both succeeded. This validates local compatibility only, not remote D1 concurrency, production secret handling, or deployment.

The adapter includes deleteExpired(now, limit) with a strict maximum of 1,000 rows per call. It is not exposed on the production Worker and no scheduled cleanup is configured. A future maintenance trigger must be separately authorized, server-side only, monitored, and bounded.

### 16. Encryption-key lifecycle — unresolved operational gate

The adapter now stores a non-secret key ID beside each AES-256-GCM ciphertext. Worker configuration uses `OAUTH_TRANSACTION_ENCRYPTION_KEYS` (JSON object mapping key IDs to base64 32-byte keys) and `OAUTH_TRANSACTION_ACTIVE_KEY_ID` (the key ID used for new writes). A bounded ring of up to five keys is accepted; the active ID must exist. Decryption selects only the key ID stored with the row and fails closed if it is missing from the configured ring. New writes always use the active key.

Before any live use, document and rehearse a controlled rotation procedure:
1. Stop issuing new OAuth transactions.
2. Wait beyond the maximum transaction TTL (currently 600 seconds) plus an operational clock-skew margin, or explicitly purge all pending transactions if emergency rotation is required.
3. Run bounded expiry cleanup until no rows remain; verify the table is empty using a privileged maintenance path.
4. Replace the Worker secret through the approved secret-management process.
5. Resume transaction creation and verify a synthetic transaction round trip.

If old rows still exist, retain their old key in the ring while switching the active ID. Remove a retired key only after privileged verification that no rows reference its ID, or after separately reviewed re-encryption. The key ring must never be committed, logged, returned to clients, or reused by another LDV unit. Local tests use ephemeral synthetic keys only. No key or secret has been created or rotated as part of this work. No key or secret has been created or rotated as part of this work.
