# LDV Creator Network — Phase 1 implementation plan

**Branch:** `creator-network-phase1-build`  
**Status:** active build planning; no live service or user intake is enabled.

## Product goal

Deliver the smallest genuinely useful version of the global creator marketplace without pretending that unbuilt features are live.

The first release supports three core roles:
- **Creator:** create and maintain a creator profile, add portfolio links, browse verified public briefs, and apply.
- **Brand client:** create an organization profile, submit a project brief as a private draft, and review applications only for its own projects.
- **LDV reviewer/admin:** verify organizations, review project briefs, publish or reject briefs, moderate creator profiles, and maintain an audit trail.

Campaign managers, finance operators, complex agency team management, messaging, contracts, invoicing, payouts, and escrow are later phases.

## First release scope

### Included
1. Email-based sign-in through a maintained authentication provider; the platform must not store passwords.
2. Email verification and account recovery.
3. Role membership with server-side checks on every protected request.
4. Creator profile: public name, country/region, languages, skills, bio, portfolio URLs, availability, and profile visibility.
5. Brand organization profile: business name, website, country, contact role, and verification status.
6. Project brief form: title, summary, category, target countries/languages, deliverables, required skills, budget range and currency, deadline, usage rights, and cancellation/revision terms.
7. Reviewer queue for organizations, creator profiles, and project briefs.
8. Public project board that exposes only approved, published, non-expired briefs.
9. Creator applications with status tracking and organization-scoped review.
10. Minimal audit events for verification, publication, role changes, and application decisions.

### Explicitly excluded from release one
- Payment collection, creator payouts, escrow, wallets, or stored card details.
- Private chat or file uploads.
- Automatic creator matching or AI scoring.
- Guaranteed work, earnings, reach, or brand partnerships.
- Public creator contact details or private client information.
- Any Amazon affiliation claim. Amazon remains an independent future opportunity target only.

## Build sequence and acceptance criteria

### Step 1 — Confirm infrastructure
- Use a dedicated Cloudflare D1 database for Creator Network only.
- Keep staging and production resources separate.
- Confirm account, region, backup/export, retention, and free-tier limits before provisioning.
- Do not deploy or create paid resources without the owner's explicit approval.

**Pass when:** a dedicated staging D1 is created by the owner, its ID is stored only in local Wrangler configuration, and a Worker dry run passes.

### Step 2 — Authentication and authorization
- Select a maintained authentication provider after checking current pricing, data region, export, and account-recovery support.
- Store only the provider's stable user ID in D1; never store raw passwords or authentication secrets in the browser.
- Implement deny-by-default authorization and server-side ownership checks.
- Require verified email before a creator can apply or a brand can submit a brief.
- Require MFA for privileged LDV administrator accounts.

**Pass when:** automated tests prove that anonymous users, creators, brands, reviewers, finance users, and administrators can access only the routes and records allowed to their role.

### Step 3 — Creator and brand onboarding
- Add creator profile create/edit/preview and consent capture.
- Add brand organization create/edit and verification queue.
- Minimize collected personal data; do not request identity documents in the initial MVP.
- Add account export, closure, and deletion workflow before public registration.

**Pass when:** profile ownership isolation, consent records, validation, rate limits, and deletion behavior are tested.

### Step 4 — Project publishing and applications
- Brand can save a private draft only for its own organization.
- LDV reviewer must approve the organization and brief before publication.
- Public project API returns an allowlist of fields only.
- Creator can apply only to an open, eligible project; duplicate applications are blocked.
- Brand can see applications only for its own project; creators can see only their own applications.
- Every decision is recorded with actor, timestamp, previous state, new state, and reason.

**Pass when:** end-to-end tests cover draft → review → published → application → shortlist/reject/select, plus paused, closed, and expired cases.

### Step 5 — Staging and launch review
- Run dependency, static, API, authorization, abuse, and mobile usability checks.
- Test backup and restore.
- Review Privacy, Terms, creator agreement, client agreement, usage rights, cancellation, and dispute processes.
- Publish official support contact only after an inbox and response owner are confirmed.

**Pass when:** all mandatory release gates are signed off and the owner explicitly approves public launch.

## Security and privacy rules

- D1 is not a substitute for row-level security. Every data read and write must pass through Worker authorization and ownership checks.
- Never trust a role, organization ID, creator ID, or owner ID supplied by the browser.
- Use parameterized SQL, strict input schemas, output allowlists, rate limits, CSRF protection where applicable, and safe error responses.
- Keep secrets in Worker secret bindings, never in GitHub source or static JavaScript.
- Store portfolio URLs first; add file uploads only after private object storage, MIME validation, malware scanning, retention, and deletion are ready.
- Keep audit events append-only and do not expose them to ordinary users.
- Do not hold client funds or promise escrow in the MVP.

## Operating model for first revenue tests

Before automating agency operations, LDV can validate demand through a small number of manually managed, written-scope campaigns. Each campaign must have a verified client, confirmed budget, creator compensation, deliverables, deadlines, content usage rights, revisions, cancellation terms, and a clear payment arrangement before work begins. No campaign should be advertised as available until those facts are confirmed.

## Current verified baseline

- Public bilingual informational website exists.
- Existing Worker code is read-only and exposes health and public-project listing routes only.
- Existing D1 migration is a design artifact; it has not been applied to a live database.
- Registration, authentication, profiles, applications, client intake, and payments are not live.
- The public website and `main` branch must remain unchanged until reviewed changes are approved and merged.
