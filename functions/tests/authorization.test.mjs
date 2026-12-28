import test from "node:test";
import assert from "node:assert/strict";
import {
  getPrincipal,
  hasGlobalRole,
  hasOrganizationRole,
  canAccessOwnCreatorData,
  canModerate,
  canSupportOrganization,
} from "../_shared/authorization.js";

function context(principal, requestBody = undefined) {
  return {
    data: principal === undefined ? {} : { principal },
    request: new Request("https://preview.example/api/private", {
      method: requestBody === undefined ? "GET" : "POST",
      body: requestBody,
      headers: requestBody === undefined ? {} : { "content-type": "application/json" },
    }),
  };
}

function principal(overrides = {}) {
  return {
    authenticated: true,
    userId: "user-a",
    accountStatus: "active",
    emailVerifiedAt: "2026-12-19T00:00:00.000Z",
    roles: [
      { role: "creator", organizationId: null, status: "active" },
      { role: "brand", organizationId: "org-a", status: "active" },
    ],
    ...overrides,
  };
}

test("anonymous context has no principal", () => {
  assert.equal(getPrincipal(context()), null);
});

test("client-supplied user and role fields never create a principal", () => {
  const ctx = context(undefined, JSON.stringify({
    userId: "user-a", role: "administrator", organizationId: "org-a",
  }));
  assert.equal(getPrincipal(ctx), null);
});

test("unverified or inactive accounts fail closed", () => {
  assert.equal(getPrincipal(context(principal({ emailVerifiedAt: null }))), null);
  assert.equal(getPrincipal(context(principal({ accountStatus: "suspended" }))), null);
  assert.equal(getPrincipal(context(principal({ authenticated: false }))), null);
});

test("global roles must not carry organization scope", () => {
  const p = getPrincipal(context(principal({
    roles: [{ role: "administrator", organizationId: "org-a", status: "active" }],
  })));
  assert.equal(p.roles.length, 0);
  assert.equal(hasGlobalRole(p, "administrator"), false);
});

test("organization roles must have an organization scope", () => {
  const p = getPrincipal(context(principal({
    roles: [{ role: "brand", organizationId: null, status: "active" }],
  })));
  assert.equal(p.roles.length, 0);
  assert.equal(hasOrganizationRole(p, "org-a", ["brand"]), false);
});

test("creator can access only their own creator data", () => {
  const p = getPrincipal(context(principal()));
  assert.equal(canAccessOwnCreatorData(p, "user-a"), true);
  assert.equal(canAccessOwnCreatorData(p, "user-b"), false);
});

test("brand membership is isolated to the exact organization", () => {
  const p = getPrincipal(context(principal()));
  assert.equal(hasOrganizationRole(p, "org-a", ["brand"]), true);
  assert.equal(hasOrganizationRole(p, "org-b", ["brand"]), false);
  assert.equal(canSupportOrganization(p, "org-b"), false);
});

test("reviewer moderation requires an active global reviewer role", () => {
  const reviewer = getPrincipal(context(principal({
    roles: [{ role: "reviewer", organizationId: null, status: "active" }],
  })));
  const brand = getPrincipal(context(principal()));
  assert.equal(canModerate(reviewer), true);
  assert.equal(canModerate(brand), false);
});

test("revoked memberships do not authorize access", () => {
  const p = getPrincipal(context(principal({
    roles: [{ role: "brand", organizationId: "org-a", status: "revoked" }],
  })));
  assert.equal(hasOrganizationRole(p, "org-a", ["brand"]), false);
});

test("principal and normalized memberships are immutable snapshots", () => {
  const p = getPrincipal(context(principal()));
  assert.equal(Object.isFrozen(p), true);
  assert.equal(Object.isFrozen(p.roles), true);
  assert.equal(Object.isFrozen(p.roles[0]), true);
});
