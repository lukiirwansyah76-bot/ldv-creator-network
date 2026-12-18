# LDV Creator Network — Authentication and Authorization Design

Status: design proposal only. No identity provider has been selected, no authentication code or schema migration has been implemented, and no private/write route is enabled.

## 1. Security objectives

1. Identify every caller using a verified identity, not a browser-supplied user ID.
2. Authorize every record operation on the server using the caller's active membership and the record's tenant/owner relationship.
3. Default-deny unknown roles, missing memberships, suspended accounts, ambiguous ownership, and unavailable authorization dependencies.
4. Keep creator personal data, organization data, campaign work, contracts, and finance records separated.
5. Keep authentication, authorization, and audit evidence distinct. A valid login is not permission to access every record.

## 2. Identity and session architecture

### Provider decision is still open

Use a reputable managed OpenID Connect (OIDC) identity provider that supports secure account recovery, email verification, MFA for privileged users, token signing-key rotation, and documented data-processing terms. Do not build password storage or password-reset flows inside the Worker.

Before selecting a provider, compare pricing/free limits, supported countries, account recovery, MFA, data processing/region, export/deletion, abuse controls, and integration with Cloudflare Workers. Record the selected provider and exact issuer/audience values before implementation.

### Required verification

- Worker validates the access token signature using the provider's published JWKS and an explicit algorithm allowlist.
- Validate issuer, audience, expiry, not-before, and required subject claims.
- Cache signing keys safely and handle key rotation; reject unknown key IDs if refresh fails.
- Never accept identity, role, organization ID, creator profile ID, or permission claims supplied only in query parameters, request bodies, or unsigned headers.
- Resolve the provider subject to an internal user record using the pair (issuer, subject); email is a contact/verification attribute, not the durable identity key.
- Account linking requires proof of control of both identities; never auto-merge accounts merely because email strings match.
- Require verified email before applications or organization invitations are accepted.
- Require MFA for platform administrators and finance operators; require step-up authentication for sensitive payout approvals, payment destination changes, and privileged account changes.
- Prefer short-lived access tokens. If browser sessions use cookies, use Secure, HttpOnly, SameSite cookies, CSRF protection on state-changing requests, and explicit session revocation/rotation.
- Never store provider secrets, signing private keys, or service credentials in Git, static website JavaScript, or D1 plaintext.

### Fail-closed behavior

Missing/invalid token: 401. Valid identity without permission: 403. Unknown route: 404. Unsupported method: 405. Identity provider/JWKS or authorization data unavailable: do not fall back to anonymous or cached broad access; return a temporary service error. Do not reveal whether another user's email or account exists.

## 3. Role model and scope

Memberships are assigned by a trusted server-side invitation/approval process. Users cannot grant roles to themselves. Organization-scoped roles require a non-null organization membership. The global administrator role is exceptional and must never be granted through public signup.

| Role | Scope | Allowed capabilities | Explicitly not allowed |
|---|---|---|---|
| Visitor | Public | Read published public project briefs and public website content | Read private profiles, applications, organization data, or submit data |
| Creator | Own creator profile | Manage own profile and portfolio; view own applications, invitations, assigned campaign work, deliverables, agreements and payout status; submit applications/deliverables when eligible | Read another creator's private data; change review results; manage organization briefs or finance records |
| Brand | One approved organization | Manage that organization's brand profile and project briefs; view applications to its own briefs; invite/select creators within approved workflow; view its own campaign and invoice summaries | Read other organizations; approve its own compliance review; mark payouts paid or change creator payout destinations |
| Campaign Manager | One approved organization | Manage assigned campaigns, campaign members, schedules, deliverable requests and operational status; access only campaign-related creator details needed to deliver work | Manage invoices/payouts, grant roles, access unrelated campaigns or private creator account data |
| Reviewer | Explicitly assigned organization/project/campaign scope | Review assigned briefs, creator applications, submitted deliverables and moderation cases; record review decisions and feedback | Edit finance data, approve payouts, change organization ownership, or review cases outside assigned scope |
| Finance Operator | One approved organization; finance-only | View organization invoices and authorized payout records; prepare/reconcile payment batches; record provider references and finance status under dual-control policy | Change creator content/review decisions, grant roles, change payout destination, or unilaterally approve and execute the same payment |
| Administrator | Platform-global, exceptional | Manage platform configuration, security incidents, account/role recovery and cross-tenant support under audited break-glass procedures | Routine access to private content or payment execution without a case, reason, least-privilege elevation and audit trail |

### Role combination rules

- A person may hold multiple organization-scoped roles only when explicitly approved and recorded.
- Prevent conflict-of-interest combinations for the same transaction: the person who creates/prepares a payout batch cannot be its sole approver or sole executor.
- Reviewer cannot review their own submission or a case where they are the creator/brand decision-maker.
- Brand and Campaign Manager permissions are restricted to the same organization ID as the resource.
- Platform Administrator is not an ordinary organization membership. Use time-limited, reason-coded elevation for support access; log every access to personal or financial records.
- A creator identity remains separate from an organization role. A creator must not gain brand/finance permissions merely by creating an organization.

## 4. Resource authorization rules

Every private query must be constrained in SQL by the verified caller context, not fetched broadly and filtered in application memory.

- Creator-owned resource: require resource.creator_profile_id to resolve to a profile whose owner_user_id equals the authenticated internal user ID.
- Organization resource: require resource.organization_id to equal an organization ID from an active role_memberships row for the authenticated user and required role.
- Campaign resource: require active membership in the campaign's organization and the required campaign assignment; creator access additionally requires matching campaign_members membership and creator ownership.
- Application: creator may read/update/withdraw only their own application within allowed status transitions; brand/reviewer may see applications only for briefs belonging to their authorized organization/assignment.
- Agreement: only the parties and explicitly assigned operational roles may access; acceptance must be attributable to the authenticated party and exact version/hash.
- Invoice: only authorized finance/brand roles in the invoice organization may read it; creators see only a deliberately published/assigned payment statement, not client billing details.
- Payout: creator sees only their own payout status; finance operators see only their organization's authorized payouts; no user can change a payout to paid without verified provider evidence and the required dual-control approval.
- Audit events: append-only, access limited to security/authorized audit roles; never expose raw audit logs to ordinary creators or brands.

Never trust organization_id, owner_user_id, creator_profile_id, role, status, amount, currency, payment destination, or actor IDs supplied by the browser. Derive or validate them server-side.

## 5. Route policy before any endpoint is implemented

| Route family | Authentication | Authorization |
|---|---|---|
| GET public projects | No | Published/open allowlist only |
| Account/profile | Yes | Self only; administrator break-glass for support |
| Creator portfolio | Yes for writes/private items | Owner; public reads only for approved public items |
| Project brief management | Yes | Brand/Campaign Manager in owning organization; reviewer only assigned review |
| Applications | Yes | Creator owns submission; organization reviewer sees only its own brief applications |
| Campaigns/members/deliverables | Yes | Organization campaign role or creator member of that campaign |
| Agreements | Yes + verified account; step-up for acceptance where appropriate | Contract party or explicitly assigned role |
| Invoices/payouts | Yes + MFA/step-up for sensitive actions | Finance scope, creator self-read; dual control for approvals/execution |
| Admin/security | Yes + MFA + time-limited elevation | Platform administrator with reason code and audit event |

No route in these families is enabled by this document. Existing Worker remains read-only.

## 6. Authorization middleware contract

Future route handlers must receive a server-created context containing:
- internal user ID resolved from verified (issuer, subject);
- account status;
- active role memberships and their organization IDs;
- authentication strength/MFA and token/session expiry;
- request correlation ID.

Handlers must call explicit policy functions such as requireAuthenticatedUser, requireActiveMembership, requireOrganizationRole, requireCreatorOwnership, requireCampaignMembership, and requireStepUp. Policy functions return deny by default. Avoid generic "isAdmin" shortcuts that bypass tenant boundaries.

For writes, validate state transitions and ownership in the same transaction or guarded SQL operation where possible. Use parameterized SQL. Log security-sensitive decisions without logging tokens, passwords, full payment details, or unnecessary personal data.

## 7. Required negative tests

Tests must prove denial, not merely success:
1. Anonymous request cannot read private routes.
2. Expired, wrong-issuer, wrong-audience, bad-signature, malformed, and revoked sessions are rejected.
3. User A cannot read or mutate User B's profile, portfolio, application, deliverable, agreement or payout.
4. Organization A cannot read or mutate Organization B's briefs, campaigns, members, invoices or payouts.
5. Creator not assigned to a campaign cannot read its private work or submit deliverables.
6. Removed/revoked membership and suspended/closed accounts lose access immediately.
7. Brand cannot access finance-only actions; finance cannot alter content/review decisions.
8. Reviewer cannot approve own work or access unassigned cases.
9. A preparer cannot solely approve/execute their own payout batch.
10. Client-supplied role/owner/organization IDs cannot elevate privileges.
11. Provider/JWKS outage fails closed.
12. CORS, Origin, Referer, and browser UI hiding are never treated as authorization controls.

Run route tests with fixtures for at least two users, two organizations, two creators, cross-organization campaigns, and conflicting roles.

## 8. Data model changes required after provider selection

Do not alter the initial migration until provider and session architecture are selected. Expected schema changes include:
- external identity table with unique (issuer, subject) and FK to users;
- explicit invitation/role-grant records with grantor, expiry, acceptance and revocation evidence;
- role constraints ensuring only supported global roles can have organization_id NULL;
- campaign assignment scope for reviewers/managers if broader than organization-wide;
- session/revocation or provider-session reference strategy if not handled fully by the identity provider;
- payout approval/execution evidence and immutable provider transaction reference;
- audit event correlation ID and structured actor/action/resource metadata.

Do not store raw access tokens or refresh tokens in ordinary D1 columns. If refresh-token persistence is unavoidable, use a reviewed encrypted secret store and rotation/revocation design.

## 9. Decisions still required

1. Select and approve the managed OIDC identity provider and its data-processing terms.
2. Decide whether organizations can invite teammates directly or all invitations require LDV approval.
3. Define whether Brand can publish briefs directly or publication requires LDV moderation.
4. Define campaign assignment boundaries for Campaign Managers and Reviewers.
5. Define payout dual-control roles, provider, and reconciliation evidence.
6. Approve privacy, retention, account deletion, support access and incident response policies.

## 10. Release gates

This proposal is not implementation approval. Before private/write routes:
- select provider and document exact token/session validation;
- review and approve role combinations and invitation lifecycle;
- implement authorization middleware and tenant-scoped data access;
- complete all negative tests above;
- complete privacy/terms, retention/deletion, backup/restore, rate limiting, monitoring and incident response;
- pass independent security review;
- obtain explicit approval for staging migration and deployment.

Until then, keep registration, login, applications, uploads, organization intake, agreements, invoices and payouts disabled.


## 11. Managed identity provider evaluation — 18 December 2026

This is a desk-research shortlist, not vendor approval, account creation, or implementation authorization. Public pricing and product features can change; re-check the vendor's current terms immediately before any production decision.

| Candidate | Published entry tier reviewed | Strengths for this project | Trade-offs / items to verify |
|---|---|---|---|
| WorkOS AuthKit | Free up to 1 million monthly active users; additional 1 million listed at $2,500/month | Email verification enabled by default; email/password, social login, magic auth, passkeys, TOTP MFA, organizations, and RBAC; hosted sign-in UI | AuthKit access tokens do not include `aud` by default: validate `client_id` against the exact app. Hosted Required MFA does not apply to SSO users and tokens do not prove MFA completion per session. Custom domain is listed separately at $99/month. WorkOS states AuthKit data is hosted in AWS us-east-1 with backups in us-west-2. Review DPA, subprocessors, transfer safeguards, deletion/export workflow, and custom-domain costs. |
| Auth0 | Free up to 25,000 MAU | Mature OIDC platform; social/passwordless/passkeys; organization support; documented user export | Pro MFA and organization RBAC appear in paid Essentials; verify exact B2C/B2B pricing, custom-domain conditions, and feature limits. |
| Clerk | Hobby free up to 50,000 monthly retained users per app | Prebuilt sign-up/sign-in/profile UI, custom domain, edge-compatible backend verification options | MFA is listed under Pro ($20/month billed annually); MRU is not the same metric as MAU. Verify data region, export/deletion and organization/role feature fit. |
| Firebase Authentication / Identity Platform | Base Firebase Auth has a separate free offering; Identity Platform changes quotas and billing | Mature web/mobile SDKs and broad social-provider support | Identity Platform adds billing/usage rules; MFA, audit logging and multi-tenancy are tied to the upgraded product. Review exact provider-specific limits and operational coupling to Google Cloud. |

### Preliminary recommendation

Keep WorkOS AuthKit as the leading candidate for a controlled technical evaluation, not as a selected provider. Its organization-first model and listed free active-user allowance fit the planned creator/brand marketplace and possible enterprise customers. Before approval, run a proof-of-concept against the actual Cloudflare Worker runtime and verify authorization-code + PKCE flow, secure cookie/session handling, token validation, logout/revocation behavior, JWKS rotation, webhook signature verification, and failure handling.

Important WorkOS token rules for the proof-of-concept:
- Discover the environment's OIDC configuration and use its exact expected issuer/JWKS URI; do not infer issuer from an unverified token.
- Validate signature, explicit algorithm, issuer, expiry and not-before; because the default AuthKit access token has no `aud`, compare `client_id` with the expected application ID (or add and validate a deliberately configured audience claim).
- Treat organization/role claims as an authentication context only. Resolve current internal user, active membership, tenant ownership and permission from Creator Network's own database for each protected operation.
- Do not claim that a token proves MFA for an individual session. Required MFA guarantees apply to supported non-SSO sign-in flows; SSO requires separate policy assurance. Sensitive payout operations need a backend-recorded, session-bound step-up verification and dual-control workflow.

### Data protection and exit requirements

WorkOS states that AuthKit stores user records, sessions (including IP address and user agent), and TOTP factors; it reports US hosting (AWS us-east-1) and backups in us-west-2. It describes GDPR/CCPA compliance, SOC 2 Type II, a DPA and international-transfer safeguards. Before selecting it, obtain and review the current DPA, subprocessors, retention schedule, deletion/backup expiry terms, export procedure, support-access controls and applicable transfer mechanism. Data residency in the United States must be reflected accurately in the privacy assessment and user-facing notices where required.

### Decision status

- [x] Public vendor comparison completed.
- [x] Preliminary candidate identified: WorkOS AuthKit.
- [ ] Provider formally selected and approved by LDV.
- [ ] DPA, privacy, data-transfer and deletion terms reviewed.
- [ ] Cost/limits rechecked and any custom-domain requirement priced.
- [ ] Cloudflare Worker proof-of-concept completed and security-reviewed.
- [ ] Production account/environment created only after explicit approval.
