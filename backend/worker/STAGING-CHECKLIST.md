# Cloudflare staging deployment checklist

Status: staging preparation only. The dedicated `ldv-creator-network-staging` D1 database exists and is empty; the staging Worker has not been deployed, no migration has been applied, and no route or custom domain has been configured.

## Required separation

- Use only the already-created dedicated D1 database named `ldv-creator-network-staging`.
- Do not reuse LDV Finance, WEB3 VISION, or any other LDV database.
- Keep the Worker name `ldv-creator-network-api-staging`.
- Do not configure a production route or custom domain during the first test.
- Keep the website's static GitHub Pages deployment independent.

## Before a first deployment

1. Review `backend/d1/SECURITY-REVIEW.md` and the corrected migration.
2. Confirm the `D1 schema integrity tests` GitHub Actions run passes; note that it uses temporary SQLite, not the live D1 database.
3. Confirm the Cloudflare dashboard still shows the dedicated staging D1 database as empty before first migration.
4. Use the committed `wrangler.toml` on the staging branch; verify it contains only the staging database ID.
5. Install Wrangler locally and authenticate using the Cloudflare CLI on the owner's device.
6. Run `npx wrangler whoami` and confirm the intended Cloudflare account.
7. Run `npx wrangler deploy --dry-run` to inspect the bundle.
8. Review the dry-run output and Worker bindings before any live deploy.

## First migration, deployment and verification — only after explicit approval

- Deploy only the staging Worker.
- Apply the initial migration to staging only, after schema review.
- Test `GET /api/health`.
- Test `GET /api/public/projects` with an empty database.
- Confirm draft, paused, closed, and expired briefs are never returned.
- Confirm foreign origins and all write methods are rejected.
- Confirm no private user, client, application, contract, or payment fields are returned.
- Delete test records after verification.

## Not in scope yet

No registration, login, creator profiles, client intake, applications, portfolio uploads, private dashboards, invoices, payouts, or payment provider. No production database or custom domain. Do not add secrets to GitHub source files or static browser JavaScript.

## Cost and safety

Cloudflare resource usage and account plan limits must be checked in the account before deployment. This repository change itself creates no Cloudflare resources and incurs no Cloudflare usage.
