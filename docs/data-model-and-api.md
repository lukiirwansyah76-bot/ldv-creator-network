# LDV Creator Network — Data Model & API Blueprint

Status: design specification only. No live database, API, user account, application intake, payment processing, or production integration is enabled by this document.

## Product boundaries

LDV Creator Network is an independent business unit under LUKI DIGITAL VISION. It has two operating tracks: a creator marketplace and a managed creator agency. Global commerce opportunities are exploratory and subject to each platform's eligibility, regional availability, terms, and approval. No Amazon affiliation or partnership is claimed.

## Roles and access

- Visitor: read public pages and published project briefs only.
- Creator: manage only their own profile, portfolio entries, applications, and messages.
- Brand client: manage only their own organization, briefs, campaign workspace, and deliverable feedback.
- Campaign manager: access assigned campaigns and creator coordination records only.
- Reviewer: review submitted profiles and project applications, without access to payment secrets.
- Finance operator: view approved invoice and payout records only; cannot approve their own payout.
- Administrator: manage platform configuration and role assignments; privileged actions require audit logging and multi-factor authentication.

Use deny-by-default authorization. A hidden button or front-end route is never an access control.

## Proposed entities

| Entity | Purpose | Key relationships |
|---|---|---|
| users | Authentication identity and account status | One user may hold approved role memberships |
| role_memberships | Role and organization scope | user_id, organization_id, role |
| creator_profiles | Public-facing creator information | owner_user_id |
| portfolio_items | Creator work samples and usage permissions | creator_profile_id |
| organizations | Brand/client organization records | created_by |
| project_briefs | Campaign scope, eligibility, budget range, status | organization_id, created_by |
| project_applications | Creator application and review status | project_id, creator_profile_id |
| campaigns | Confirmed managed campaign workspace | organization_id, manager_id |
| campaign_members | Assigned creators and responsibilities | campaign_id, creator_profile_id |
| deliverables | Submission, feedback, approval, usage-rights record | campaign_id, creator_id |
| agreements | Versioned written terms and acceptance evidence | project_id or campaign_id |
| invoices | Client billing records | organization_id, campaign_id |
| payout_records | Approved creator compensation ledger | creator_id, invoice_id |
| consent_records | Privacy notices and consent history | user_id |
| audit_events | Append-only record of privileged changes | actor_user_id, target_type, target_id |

Do not store card data, passwords in application tables, identity documents, or unnecessary sensitive data. Use a compliant payment provider for payment credentials if payments are introduced.

## Lifecycle states

Project brief: draft → review → published → paused/closed.

Application: submitted → screening → shortlisted/rejected/withdrawn → selected.

Campaign: proposed → awaiting agreement → confirmed → in progress → review → completed/cancelled.

Deliverable: pending → submitted → revision requested → approved → archived.

Only authorized server-side transitions may change states. Every transition records actor, timestamp, previous state, new state, and reason.

## API surface (future, authenticated server-side)

- GET /api/public/projects — published briefs only; omit private client details.
- GET /api/creator/me — authenticated creator's own profile.
- PATCH /api/creator/me — update own permitted profile fields.
- POST /api/projects/{id}/applications — submit an application after eligibility checks.
- GET /api/creator/applications — own applications only.
- POST /api/brand/projects — create a private draft brief for an authorized organization.
- GET /api/brand/projects — organization-scoped project list.
- POST /api/campaigns/{id}/deliverables — submit an assigned deliverable.
- POST /api/admin/reviews/{id}/decision — reviewer-only decision with audit event.

All endpoints require server-side input validation, authorization, rate limits, CSRF protection where cookie sessions are used, safe output encoding, and structured error responses. Public endpoints must not expose email addresses, private briefs, contracts, or application data.

## Security baseline

1. Use a maintained authentication provider; never build password storage from scratch.
2. Require email verification before applying or accepting invitations.
3. Enforce organization and record ownership on every server request.
4. Use least-privilege database policies and test them as anonymous, creator, brand, reviewer, finance, and admin roles.
5. Store secrets only in server-side environment secret storage; never in static HTML or browser JavaScript.
6. Add rate limits, bot protection, abuse reporting, and account recovery safeguards.
7. Validate uploads by size, MIME signature, extension, and malware scanning; keep private files in non-public object storage.
8. Encrypt transport, minimize collected personal data, set retention/deletion rules, and record consent.
9. Keep immutable audit trails for role changes, approvals, contract changes, and payouts.
10. Back up data and test restoration before production launch.

## Money, contracts, and rights

No paid project may be published as confirmed unless the client brief, budget, deliverables, deadlines, usage rights, revision limits, cancellation terms, and payment milestones are documented. Creator compensation must be agreed before work begins. Separate platform/agency fees from creator compensation and disclose deductions clearly. Do not hold client funds or promise escrow until a compliant payment flow and applicable legal requirements are verified.

## Launch gates

Do not enable registration, applications, client intake, file uploads, or payment until authentication, role isolation, privacy notice, terms, data deletion process, backups, audit logs, abuse handling, and end-to-end tests pass. Keep the current public website informational until these gates are met.
