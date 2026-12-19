# Cloudflare Pages preview runbook

**Purpose:** create an isolated preview of LDV Creator Network without replacing GitHub Pages.
**Status:** prepared; not executed. The current workspace has no connected Cloudflare account control, so account-side project/database creation must be performed by the owner in the Cloudflare dashboard.
**Cost guardrail:** use Free-tier resources only. Do not enable paid Workers, buy a domain, or create paid add-ons.

## Phase A — create a static preview first (no database)

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Select **Create application** → **Pages** → **Connect to Git**.
3. Connect GitHub and select `lukiirwansyah76-bot/ldv-creator-network`.
4. Name the new project `ldv-creator-network-preview`.
5. Framework preset: **None**.
6. Root directory: repository root (`/`).
7. Build command: leave blank (the site is plain static HTML/CSS/JS).
8. Build output directory: repository root (`.`).
9. Production branch: `main`. This only controls the new Pages project's own `pages.dev` deployment; do not attach a custom domain or change GitHub Pages.
10. Save and let Cloudflare build the initial preview. The Git branch `creator-network-phase1-build` should also be available as a branch preview after the project is connected.

The repository's `functions/` directory is at the root, as required by Pages Functions. The root `_routes.json` invokes Functions only for `/api/*`, leaving static assets to be served directly.

## Phase B — inspect the preview before adding a database

Check the Pages preview URL:
- `/` and all navigation pages load.
- `/assets/site.css` and `/assets/site.js` load.
- `/robots.txt`, `/sitemap.xml`, and `/llms.txt` load.
- `/api/health` returns 503 while no D1 binding exists (expected fail-closed behavior).
- `/api/public/projects` returns 503 while no D1 binding exists (expected fail-closed behavior).
- No GitHub Pages URL or DNS setting has been changed.

If static assets fail, stop and fix the preview configuration before proceeding.

## Phase C — staging D1 (separate approval and schema review)

Do not create or bind D1 until the owner approves the database step and the migration has been reviewed.

When approved:
1. Create one dedicated D1 database named `ldv-creator-network-staging`.
2. Never reuse another LDV project's database.
3. Add a D1 binding to the Pages **Preview** environment only, with variable name `DB`.
4. Review `backend/d1/migrations/0001_initial_schema.sql` and test it against a disposable database.
5. Apply the reviewed migration to the staging D1 only, never production.
6. Redeploy the preview so the binding takes effect.
7. Verify health returns 200 and public projects returns an empty array on a fresh schema.
8. Seed only synthetic test data; verify draft, paused, closed, and expired briefs are never public.

Cloudflare documents the Pages D1 binding flow at:
https://developers.cloudflare.com/pages/functions/bindings/

## Stop conditions

Stop immediately if the dashboard requests a paid plan, payment method, domain purchase, or a production database. Do not accept paid upgrades or modify billing. Do not add secrets or enable authentication during this preview phase.

## Rollback

The preview is isolated on its `pages.dev` hostname. If anything fails, stop using the preview deployment. The existing GitHub Pages site and its DNS remain unchanged.
