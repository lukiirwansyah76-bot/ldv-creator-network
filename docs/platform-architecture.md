# LDV Creator Network — Platform Architecture

## Current state
The public website is an informational launch foundation. Creator registration, business intake, project applications, payments, messaging and user accounts are not active. No production personal data is collected.

## Product modules
1. Public website: overview, creator information, business services, project board, agency, commerce pathways, FAQ, privacy and terms.
2. Creator workspace (planned): profile, skills, portfolio, region/languages, availability, applications, assignment milestones and payout records.
3. Business workspace (planned): organization verification, campaign brief, budget, deliverables, creator shortlist, approvals and reporting.
4. Marketplace (planned): verified briefs, eligibility, applications, selection, agreements, milestones and completion.
5. LDV operations console (planned): verification queue, project moderation, dispute handling, audit trail and role management.

## Proposed data entities
- users: internal ID, login identity reference, role, status, created/updated timestamps.
- creator_profiles: user ID, public display name, country/region, languages, skills, bio, portfolio links, availability and visibility settings.
- business_profiles: owner user ID, legal/business display details, website, verification status and contact preferences.
- projects: business ID, title, brief, category, target region/language, deliverables, budget range, schedule, usage rights, status and moderation metadata.
- applications: project ID, creator ID, proposal, status, submitted timestamp and reviewer decision.
- agreements: project ID, parties, scope, compensation, milestones, licensing, cancellation and signed-document references.
- milestones: agreement ID, description, due date, acceptance state and evidence references.
- payment_records: agreement ID, payer/payee references, amount, currency, fees, status and provider transaction reference.
- messages: conversation ID, sender, recipient, message body, moderation state and timestamps.
- audit_logs: actor, action, entity, entity ID, timestamp and minimal change metadata.
- consent_records: user, policy version, purpose, consent state and timestamp.

## Security requirements before launch
- Use a dedicated project database and credentials; do not reuse another LDV project's database without explicit approval.
- Enforce server-side authorization and least-privilege roles. Never trust role values or ownership IDs supplied by the browser.
- Keep private records inaccessible by default; apply row-level access rules and test cross-account isolation.
- Store passwords only through a trusted authentication provider; never store plaintext passwords.
- Keep API keys, service-role credentials and payment secrets server-side only.
- Validate and rate-limit all public inputs; add spam and abuse controls.
- Verify business identities and project briefs before publication.
- Use written agreements for compensation, usage rights, cancellation and dispute handling.
- Use a reputable payment provider; do not hold client funds or promise escrow until the legal and operational model is reviewed.
- Minimize personal data, define retention/deletion processes, publish accurate privacy terms and obtain consent where required.
- Maintain audit logs, backups, incident response and security tests before accepting real users.

## Safe build sequence
1. Confirm an isolated backend provider and data-region requirements.
2. Implement authentication and role model.
3. Create schema, access policies and automated isolation tests.
4. Build creator and business profile flows with explicit consent.
5. Build moderated project publishing and application workflows.
6. Add agreements and milestone tracking.
7. Integrate payments only after provider, compliance and refund/dispute flows are verified.
8. Run security and usability tests before opening public registration.

## Commercial integrity
LDV Creator Network is independent. Amazon and other commerce platforms are research targets only unless a formal program application is accepted or a written partnership is confirmed. Never display a partner logo or imply endorsement without permission. Affiliate links, when used, require program compliance and clear disclosure.

## Launch gate
Do not activate registration, upload forms, payments or user dashboards until the backend, privacy disclosures, access controls, moderation and operational support are implemented and tested.
