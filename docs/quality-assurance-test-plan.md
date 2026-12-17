# Quality Assurance & Security Test Plan

Status: test plan only. Tests have not yet been run because no production backend exists.

## Roles to test
Visitor, creator, brand member, campaign manager, reviewer, finance operator, administrator.

## Authorization tests
- Visitor cannot read private profiles, applications, briefs, contracts, messages, or financial records.
- Creator A cannot read or change Creator B's profile, applications, submissions, or payout details.
- Brand A cannot read or change Brand B's briefs, campaign records, or invoices.
- Creator cannot change their own review status, role, compensation approval, or payout status.
- Reviewer cannot approve their own privileged action or access unrelated finance details.
- Finance operator cannot change creator role or approve their own payout.
- Administrator actions are logged; sensitive actions require MFA and a second approver where defined.

## Input and upload tests
- Reject malformed, oversized, unexpected, and executable uploads.
- Validate actual file signatures, not only filename extensions or browser MIME claims.
- Escape user-generated text to prevent script injection.
- Validate URLs and prevent server-side request forgery if URL fetching is introduced.
- Apply rate limits to authentication, search, applications, messaging, and uploads.
- Prevent duplicate submissions and unsafe state transitions.

## Privacy tests
- Verify consent and notice versions are recorded.
- Ensure public responses exclude private email, phone, contracts, and payment data.
- Test account export and deletion workflows.
- Confirm retention periods and backup deletion policy.
- Verify logs do not contain passwords, tokens, or unnecessary personal data.

## Workflow tests
- Draft project cannot appear in public listing.
- Project cannot publish without required scope, budget approval, and owner.
- Application cannot be submitted after close date or by an ineligible account.
- Campaign cannot start before required agreements are accepted.
- Deliverable cannot be approved by an unauthorized user.
- Payout cannot be marked paid without verified payment evidence and required approvals.
- Every state transition creates an audit event.

## Release gates
A production launch requires passing all applicable tests, security review, backup restoration test, privacy/legal review, support process, incident response ownership, and explicit launch approval. Until then, keep registration, applications, uploads, client intake, and payments disabled.
