# LDV Creator Network — Phase 1 role and access matrix

This matrix is a build contract for the first release. It is not evidence that these permissions are already implemented.

| Capability | Visitor | Creator | Brand member | LDV reviewer | LDV admin |
|---|---:|---:|---:|---:|---:|
| Read public pages and published briefs | Yes | Yes | Yes | Yes | Yes |
| Create/edit own creator profile | No | Yes | No | Review only | Support only |
| Read public creator profile fields | Public fields only | Public fields only | Public fields only | Yes | Yes |
| Create/edit own organization | No | No | Yes, own org | Review only | Support only |
| Create private project draft | No | No | Own org only | No | Support only |
| Submit project for review | No | No | Own org only | No | Support only |
| Publish/reject project brief | No | No | No | Yes | Yes |
| Apply to published project | No | Yes | No | No | Support only |
| Read own applications | No | Yes | No | Review queue only | Audited support |
| Review applications | No | No | Own projects only | Moderation only | Audited support |
| Change user roles | No | No | No | No | Yes, MFA + audit |
| Read payment secrets or card data | No | No | No | No | No |

## Non-negotiable authorization rules

1. Authorization is enforced in the Worker on every request. Hiding a button or page is not security.
2. A creator can read and change only their own private profile and applications.
3. A brand member can access only organizations where they have an active membership, and only projects/applications belonging to those organizations.
4. A reviewer can access only records required for moderation; reviewers cannot alter payout or authentication settings.
5. Administrator actions require MFA and create append-only audit events.
6. No role can access passwords, authentication-provider secrets, or payment-card data.
7. Public endpoints return an explicit field allowlist. Never serialize database rows wholesale.
8. Cross-tenant access tests must use at least two creator accounts and two organizations to prove isolation.

## Required negative tests

- Creator A cannot read or edit Creator B's profile, portfolio, or applications.
- Brand A cannot read or alter Brand B's draft projects or applications.
- A brand cannot publish its own project without reviewer approval.
- A creator cannot apply to draft, paused, closed, expired, or ineligible projects.
- Anonymous visitors cannot call protected write endpoints.
- A suspended or closed account cannot use authenticated actions.
- A reviewer cannot grant administrator privileges or approve their own privileged role.
- Invalid, oversized, or unexpected input is rejected without exposing stack traces or private data.
- Repeated registration, application, and login attempts are rate-limited.

## Release gate

Do not open public registration or applications until every positive and negative test passes in staging, privacy/terms are reviewed, deletion/export works, backups can be restored, and the owner approves launch.
