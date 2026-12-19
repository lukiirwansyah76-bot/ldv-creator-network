# Cloudflare Pages staging plan

**Status:** code scaffold only. No Cloudflare project, D1 database, domain, deployment, or billing change has been made.

## Why Pages Functions

The public site currently lives on GitHub Pages. A separate `workers.dev` API would be a different site and complicate cookie-based authentication. Cloudflare Pages can serve this static site and its Functions from one origin, enabling a same-origin API path before authentication is introduced.

## Files prepared

- `functions/api/health.js` — read-only D1 health check.
- `functions/api/public/projects.js` — allowlisted published-project listing.
- `functions/_shared/json.js` — common no-store JSON response helpers.
- `_routes.json` — invokes Functions only for `/api/*`; static pages remain static assets.

No sign-up, login, session, profile, application, client intake, upload, payment, or admin route is implemented.

## Staging settings (when owner approves)

- Connect the existing GitHub repository to a **new, separate Cloudflare Pages project**.
- Production branch: keep unset/disabled during preview testing, or configure only after branch strategy is approved.
- Build command: none (static HTML/CSS/JS).
- Build output directory: `/` (repository root).
- Functions directory: `/functions` (default convention).
- Create a dedicated D1 database for this project only, then bind it as `DB` in the Pages project.
- Do not reuse any LDV Finance, WEB3 VISION, or other project database.
- Deploy a preview first; do not change DNS, custom domains, GitHub Pages, or production branch.

## Preview verification

1. Open the preview URL and confirm all existing pages, CSS, JavaScript, sitemap, and robots file load.
2. Call `/api/health`; expect 200 only after a D1 binding exists and can query.
3. Call `/api/public/projects`; expect an empty `items` list on a fresh schema.
4. Verify unpublished, paused, closed, and expired briefs are not exposed.
5. Verify invalid pagination returns 400, missing DB returns 503, and unknown routes return 404.
6. Verify no API response is cached.
7. Confirm the original GitHub Pages site remains available and unchanged.

## Important deployment note

The current D1 schema is still design-only. A new staging D1 database and an approved migration review are prerequisites. Do not apply the migration automatically during build/deploy. No Wrangler secrets or production auth keys are required for these read-only routes.

## Rollback

Simply stop using the Pages preview. The existing GitHub Pages URL remains the public site until the owner explicitly approves a later cutover. Do not delete the old deployment.
