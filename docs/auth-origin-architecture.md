# Authentication origin architecture gate

**Status:** required design decision before implementing public sign-in.
**Date:** 2026-12-19.
**Production changes:** none.

## Current verified topology

- Public static website: `https://lukiirwansyah76-bot.github.io/ldv-creator-network/`
- Planned API: a separate Cloudflare Worker (currently only a template; no Worker exists).
- Planned identity database: a dedicated D1 binding (no database has been created).

These are different sites/origins. CORS permission alone does not make browser cookies first-party, and it does not provide authentication.

## Why this blocks a safe public login

Better Auth uses session cookies by default. A browser page hosted on GitHub Pages calling an API on a separate `workers.dev` origin may need cross-site cookies. Browser third-party-cookie restrictions and cookie SameSite rules can prevent those sessions from being stored or sent consistently. A permissive CORS header is not a reliable fix and must never be treated as authorization.

Do not work around this by putting long-lived session tokens in localStorage, disabling browser protections, or allowing wildcard origins.

## Recommended architecture

Prefer serving the public frontend and authentication/API routes from the **same origin** before enabling public login. Two viable paths:

### Option A — Cloudflare Pages + Pages Functions

- Move the existing static site to a Cloudflare Pages project after owner approval.
- Put API/auth endpoints in Pages Functions so the browser uses same-origin paths such as `/api/auth/*`.
- Bind a dedicated staging D1 database to the Pages project.
- Keep the GitHub repository as source control; do not delete or disable GitHub Pages until the Pages deployment has been verified and the owner approves the switch.

### Option B — One Cloudflare Worker serving assets and API

- Configure the Worker to serve the static site assets and route `/api/*` on the same origin.
- Keep asset deployment and API deployment in one reviewed release pipeline.
- Verify caching rules never cache private or session responses.

A custom domain with same-site frontend and API subdomains can also be considered, but requires domain ownership and careful cookie configuration. Do not purchase a domain or incur a recurring charge without approval.

## Safe sequence

1. Keep the current GitHub Pages site unchanged.
2. Select Option A or B and approve the hosting migration separately.
3. Create an isolated local test setup; no Cloudflare resource is needed for the first unit tests.
4. Verify Better Auth 1.7.30 against D1 using a disposable local D1 database, including schema/migration behavior.
5. Test sign-up, email verification, sign-in, sign-out, session expiry, CSRF/origin rejection, and cookie behavior in real browsers.
6. Only after the same-origin staging deployment and security tests pass, consider enabling registration.
7. Do not merge or deploy production auth without explicit owner approval.

## Decision still required

The owner must approve the hosting topology (Cloudflare Pages Functions or Worker-served assets) before public auth implementation. Until then, keep the API read-only and do not expose signup/login endpoints.
