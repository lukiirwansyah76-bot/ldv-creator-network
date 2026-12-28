// Authorization policy helpers for future protected Pages Functions.
// SECURITY: context.data.principal must be populated ONLY by verified server-side
// session middleware. Never construct it from request JSON, query params, or headers.
// This module is intentionally not wired to any route until auth middleware exists.

const GLOBAL_ROLES = new Set(["creator", "reviewer", "administrator"]);
const ORGANIZATION_ROLES = new Set(["brand", "campaign_manager"]);

export function getPrincipal(context) {
  const candidate = context?.data?.principal;
  if (!candidate || typeof candidate !== "object") return null;
  if (candidate.authenticated !== true) return null;
  if (typeof candidate.userId !== "string" || candidate.userId.length === 0) return null;
  if (candidate.accountStatus !== "active") return null;
  if (!candidate.emailVerifiedAt) return null;
  if (!Array.isArray(candidate.roles)) return null;

  const roles = candidate.roles.filter((membership) => {
    if (!membership || membership.status !== "active") return false;
    if (typeof membership.role !== "string") return false;
    if (GLOBAL_ROLES.has(membership.role)) return membership.organizationId == null;
    if (ORGANIZATION_ROLES.has(membership.role)) {
      return typeof membership.organizationId === "string"
        && membership.organizationId.length > 0;
    }
    return false;
  });

  return Object.freeze({
    userId: candidate.userId,
    accountStatus: candidate.accountStatus,
    emailVerifiedAt: candidate.emailVerifiedAt,
    roles: Object.freeze(roles.map((membership) => Object.freeze({
      role: membership.role,
      organizationId: membership.organizationId ?? null,
      status: membership.status,
    }))),
  });
}

export function hasGlobalRole(principal, role) {
  if (!principal || !GLOBAL_ROLES.has(role)) return false;
  return principal.roles.some((membership) =>
    membership.role === role && membership.organizationId === null
      && membership.status === "active"
  );
}

export function hasOrganizationRole(principal, organizationId, allowedRoles) {
  if (!principal || typeof organizationId !== "string" || !organizationId) return false;
  if (!Array.isArray(allowedRoles)) return false;
  return principal.roles.some((membership) =>
    allowedRoles.includes(membership.role)
      && ORGANIZATION_ROLES.has(membership.role)
      && membership.organizationId === organizationId
      && membership.status === "active"
  );
}

export function canAccessOwnCreatorData(principal, ownerUserId) {
  return Boolean(principal && typeof ownerUserId === "string"
    && principal.userId === ownerUserId
    && hasGlobalRole(principal, "creator"));
}

export function canModerate(principal) {
  return hasGlobalRole(principal, "reviewer")
    || hasGlobalRole(principal, "administrator");
}

export function canSupportOrganization(principal, organizationId) {
  return hasGlobalRole(principal, "administrator")
    || hasOrganizationRole(principal, organizationId, ["brand"]);
}
