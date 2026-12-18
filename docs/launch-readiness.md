# LDV Creator Network — Launch Readiness Checklist

This checklist is a release gate, not a statement that the items are already implemented.

## Public website
- [x] Public informational foundation published.
- [x] Creator, brand, projects, agency, Amazon, FAQ, privacy, and terms pages present.
- [x] Indonesian and English homepage content.
- [x] Clearly state that applications, projects, and paid campaigns are not yet open.
- [x] Amazon independence and no-partnership disclaimer.
- [ ] Verify language switching on every secondary page, including footer and page metadata.
- [ ] Test mobile navigation and keyboard accessibility on a real device.
- [ ] Add a public contact channel only after an inbox and response owner are confirmed.

## Backend and identity
- [x] Draft authentication and authorization architecture and role/scope matrix (design only; provider and implementation remain pending).
- [x] Compare managed OIDC providers; WorkOS AuthKit is the preliminary candidate only (not selected or approved).
- [ ] Formally select and approve a managed OIDC identity provider after DPA/data-region, deletion/export, pricing, and Cloudflare Worker proof-of-concept review.
- [ ] Choose a dedicated, isolated backend for Creator Network.
- [ ] Confirm exact free-tier limits, data region, export, backup, and deletion options before selection (WorkOS preliminary research notes US hosting).
- [x] Draft WorkOS × Cloudflare Worker proof-of-concept flow and negative-test plan (documentation only; no account, code, route or secret).
- [ ] Prove same-site/session-cookie architecture across GitHub Pages and Worker hosts before browser login.
- [ ] Configure authentication, email verification, MFA for privileged roles, and session revocation.
- [ ] Implement server-side role membership, invitation lifecycle, tenant-scoped authorization, and audited break-glass support access.
- [ ] Test every route as visitor, creator, brand, reviewer, finance, and administrator.
- [ ] Add rate limiting, abuse controls, audit logs, and recovery process.
- [ ] Verify privacy notice, terms, consent, retention, and deletion workflows.

## Marketplace operations
- [ ] Define creator profile fields and moderation rules.
- [ ] Define project brief template and minimum budget/compensation disclosure.
- [ ] Define application review, rejection, withdrawal, and dispute process.
- [ ] Define written agreement and usage-rights acceptance.
- [ ] Confirm who owns client service, creator support, and campaign delivery.
- [ ] Publish only real, verified opportunities with confirmed budgets and availability.

## Finance and legal
- [ ] Define agency fee and creator payout policy transparently.
- [ ] Confirm invoicing, tax, refund, cancellation, and dispute handling.
- [ ] Select a compliant payment provider only when needed.
- [ ] Do not store payment card data or promise escrow without an approved provider and legal review.
- [ ] Confirm applicable Indonesian and international privacy, consumer, tax, and contract obligations.

## Go-live criteria
- [ ] Security review passed.
- [ ] Backup and restore test passed.
- [ ] Privacy and terms reviewed and published.
- [ ] End-to-end tests passed for registration through project completion.
- [ ] Support and incident response owners assigned.
- [ ] Explicit launch approval recorded.

Until all mandatory gates pass, keep public registration, applications, client intake, uploads, and payments disabled.
