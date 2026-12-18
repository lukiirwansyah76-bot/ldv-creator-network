import test from "node:test";
import assert from "node:assert/strict";
import { validateOidcMetadata } from "./auth-oidc-metadata.mjs";

const expectedIssuer = "https://api.workos.com/user_management/client_synthetic";
const allowedJwksHosts = ["api.workos.com"];

test("accepts synthetic discovery metadata matching pinned issuer and JWKS host", () => {
  const result = validateOidcMetadata({
    issuer: expectedIssuer,
    jwks_uri: "https://api.workos.com/synthetic/jwks"
  }, { expectedIssuer, allowedJwksHosts });
  assert.equal(result.issuer, expectedIssuer);
  assert.equal(result.jwksUrl, "https://api.workos.com/synthetic/jwks");
});

test("rejects issuer mismatch and missing metadata", () => {
  assert.throws(() => validateOidcMetadata({
    issuer: "https://evil.example", jwks_uri: "https://api.workos.com/jwks"
  }, { expectedIssuer, allowedJwksHosts }), /issuer_or_jwks/);
  assert.throws(() => validateOidcMetadata({}, { expectedIssuer, allowedJwksHosts }), /issuer_or_jwks/);
});

test("rejects non-HTTPS, unallowlisted, credentialed or query-bearing JWKS URLs", () => {
  for (const jwks_uri of [
    "http://api.workos.com/jwks",
    "https://evil.example/jwks",
    "https://user:pass@api.workos.com/jwks",
    "https://api.workos.com/jwks?redirect=https://evil.example",
    "https://api.workos.com/jwks#fragment"
  ]) {
    assert.throws(() => validateOidcMetadata({
      issuer: expectedIssuer, jwks_uri
    }, { expectedIssuer, allowedJwksHosts }), /untrusted_oidc_jwks_uri/);
  }
});

test("requires explicit pinned issuer and JWKS host allowlist", () => {
  assert.throws(() => validateOidcMetadata({
    issuer: expectedIssuer, jwks_uri: "https://api.workos.com/jwks"
  }), /configuration/);
});
