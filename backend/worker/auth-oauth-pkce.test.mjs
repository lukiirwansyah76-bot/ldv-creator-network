import test from "node:test";
import assert from "node:assert/strict";
import {
  createOAuthTransaction,
  buildAuthorizationRequest,
  validateOAuthCallback
} from "./auth-oauth-pkce.mjs";

const authorizationEndpoint = "https://api.workos.com/user_management/authorize";
const redirectUri = "https://auth.example.test/auth/callback";
const allowedHosts = ["api.workos.com", "auth.example.test"];
const state = "s".repeat(43);
const nonce = "n".repeat(43);
const verifier = "v".repeat(43);
const baseConfig = {
  authorizationEndpoint,
  allowedAuthorizationHosts: ["api.workos.com"],
  clientId: "client_synthetic",
  redirectUri,
  allowedRedirectHosts: ["auth.example.test"],
  state, nonce, codeVerifier: verifier
};

test("creates cryptographically random state, nonce and PKCE verifier", async () => {
  const a = await createOAuthTransaction();
  const b = await createOAuthTransaction();
  for (const value of [a.state, a.nonce, a.codeVerifier, a.codeChallenge]) {
    assert.match(value, /^[A-Za-z0-9_-]{43}$/);
  }
  assert.equal(a.codeChallengeMethod, "S256");
  assert.notEqual(a.state, b.state);
  assert.notEqual(a.nonce, b.nonce);
  assert.notEqual(a.codeVerifier, b.codeVerifier);
});

test("builds Authorization Code request with S256 and exact redirect URI", async () => {
  const result = await buildAuthorizationRequest(baseConfig);
  const url = new URL(result.url);
  assert.equal(url.origin + url.pathname, authorizationEndpoint);
  assert.equal(url.searchParams.get("client_id"), "client_synthetic");
  assert.equal(url.searchParams.get("redirect_uri"), redirectUri);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("state"), state);
  assert.equal(url.searchParams.get("nonce"), nonce);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), result.codeChallenge);
  assert.equal(url.searchParams.has("code_verifier"), false);
  assert.equal(url.searchParams.get("scope"), "openid profile email");
});

test("PKCE challenge is SHA-256 base64url of verifier", async () => {
  const result = await buildAuthorizationRequest(baseConfig);
  const expected = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  ).toString("base64url");
  assert.equal(result.codeChallenge, expected);
});

test("rejects untrusted endpoints and callback URLs", async () => {
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, authorizationEndpoint: "http://api.workos.com/authorize"
  }), /authorization_endpoint/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, authorizationEndpoint: "https://evil.example/authorize"
  }), /authorization_endpoint/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, redirectUri: "https://evil.example/callback"
  }), /redirect_uri/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, redirectUri: "https://user:pass@auth.example.test/callback"
  }), /redirect_uri/);
});

test("rejects malformed verifier, weak state/nonce and scope without openid", async () => {
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, codeVerifier: "short"
  }), /code_verifier/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, state: "short"
  }), /authorization_configuration/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, nonce: "short"
  }), /authorization_configuration/);
  await assert.rejects(() => buildAuthorizationRequest({
    ...baseConfig, scope: "profile email"
  }), /authorization_configuration/);
});

test("accepts matching callback state and one authorization code", () => {
  const result = validateOAuthCallback(
    redirectUri + "?code=synthetic-code&state=" + state,
    { expectedCallbackUrl: redirectUri, expectedState: state }
  );
  assert.deepEqual(result, { ok: true, code: "synthetic-code", state });
});

test("rejects missing, mismatched and duplicate state; rejects callback URI mismatch", () => {
  for (const url of [
    redirectUri + "?code=abc",
    redirectUri + "?code=abc&state=" + "x".repeat(43),
    redirectUri + "?code=abc&state=" + state + "&state=" + state,
    "https://evil.example/auth/callback?code=abc&state=" + state,
    redirectUri + "/extra?code=abc&state=" + state
  ]) {
    assert.throws(() => validateOAuthCallback(url, {
      expectedCallbackUrl: redirectUri, expectedState: state
    }));
  }
});

test("rejects callback parameter pollution, fragments and conflicting results", () => {
  for (const suffix of [
    "&next=https://evil.example",
    "&code=second",
    "&error=access_denied",
    "#fragment"
  ]) {
    assert.throws(() => validateOAuthCallback(
      redirectUri + "?code=abc&state=" + state + suffix,
      { expectedCallbackUrl: redirectUri, expectedState: state }
    ));
  }
});

test("returns a bounded provider error without trusting description text", () => {
  const result = validateOAuthCallback(
    redirectUri + "?error=access_denied&error_description=" +
      encodeURIComponent("Sensitive provider detail") + "&state=" + state,
    { expectedCallbackUrl: redirectUri, expectedState: state }
  );
  assert.deepEqual(result, { ok: false, error: "access_denied" });
});

test("rejects malformed authorization code and oversized code", () => {
  for (const code of ["bad code", "x".repeat(4097)]) {
    assert.throws(() => validateOAuthCallback(
      redirectUri + "?code=" + encodeURIComponent(code) + "&state=" + state,
      { expectedCallbackUrl: redirectUri, expectedState: state }
    ), /invalid_code/);
  }
});

test("requires callback validation configuration", () => {
  assert.throws(() => validateOAuthCallback(redirectUri + "?code=x&state=" + state), /configuration/);
});
