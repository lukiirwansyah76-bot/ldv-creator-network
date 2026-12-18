import test from "node:test";
import assert from "node:assert/strict";
import { fetchAndValidateOidcMetadata } from "./auth-oidc-discovery-fetch.mjs";

const issuer = "https://api.workos.com/user_management/client_synthetic";
const discoveryUrl = "https://api.workos.com/.well-known/openid-configuration";
const allowedDiscoveryHosts = ["api.workos.com"];
const allowedJwksHosts = ["api.workos.com"];
const metadata = {
  issuer,
  jwks_uri: "https://api.workos.com/synthetic/jwks",
  authorization_endpoint: "https://api.workos.com/oauth/authorize",
  token_endpoint: "https://api.workos.com/oauth/token",
  response_types_supported: ["code"],
  code_challenge_methods_supported: ["S256"]
};
function response(body, {
  status = 200, contentType = "application/json", redirected = false,
  contentLength
} = {}) {
  return {
    status, redirected,
    headers: { get: name => {
      if (name.toLowerCase() === "content-type") return contentType;
      if (name.toLowerCase() === "content-length") return contentLength ?? null;
      return null;
    } },
    text: async () => typeof body === "string" ? body : JSON.stringify(body)
  };
}
function config(fetcher, overrides = {}) {
  return {
    discoveryUrl, allowedDiscoveryHosts, expectedIssuer: issuer,
    allowedJwksHosts, fetcher, ...overrides
  };
}

test("fetches fixed discovery URL and validates issuer plus JWKS URI", async () => {
  let called = 0;
  const result = await fetchAndValidateOidcMetadata(config(async (url, options) => {
    called++;
    assert.equal(url, discoveryUrl);
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.match(options.headers.accept, /application\/json/);
    return response(metadata);
  }));
  assert.equal(called, 1);
  assert.equal(result.issuer, issuer);
  assert.equal(result.jwksUrl, metadata.jwks_uri);
  assert.equal(result.metadata.authorization_endpoint, metadata.authorization_endpoint);
});

test("rejects discovery URL not HTTPS or outside configured host allowlist", async () => {
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => response(metadata), {
    discoveryUrl: "http://api.workos.com/.well-known/openid-configuration"
  })), /HTTPS/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => response(metadata), {
    discoveryUrl: "https://evil.example/.well-known/openid-configuration"
  })), /HTTPS/);
});

test("rejects redirects, non-200 responses and wrong content type", async () => {
  for (const result of [
    response(metadata, { status: 302, redirected: true }),
    response(metadata, { status: 503 }),
    response(metadata, { contentType: "text/html" })
  ]) {
    await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => result)), /oidc_discovery_/);
  }
});

test("rejects malformed JSON and oversized metadata documents", async () => {
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => response("{bad json"))), /invalid_json/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => response(" ".repeat(33 * 1024)))), /too_large/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () =>
    response(metadata, { contentLength: String(33 * 1024) }))), /too_large/);
});

test("rejects issuer mismatch and untrusted JWKS host from fetched document", async () => {
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () =>
    response({ ...metadata, issuer: "https://attacker.example" }))), /issuer_or_jwks/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () =>
    response({ ...metadata, jwks_uri: "https://evil.example/jwks" }))), /untrusted_oidc_jwks_uri/);
});

test("fails closed on network and timeout errors", async () => {
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => {
    throw new Error("simulated network outage");
  })), /simulated network outage/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async (_url, options) => {
    assert.ok(options.signal);
    throw new Error("simulated timeout");
  })), /simulated timeout/);
});

test("requires explicit discovery and JWKS trust configuration", async () => {
  await assert.rejects(() => fetchAndValidateOidcMetadata({
    fetcher: async () => response(metadata)
  }), /configuration/);
  await assert.rejects(() => fetchAndValidateOidcMetadata(config(async () => response(metadata), {
    timeoutMs: 50
  })), /configuration/);
});

test("does not return arbitrary discovery document fields", async () => {
  const result = await fetchAndValidateOidcMetadata(config(async () =>
    response({ ...metadata, malicious_extra: "untrusted value" })));
  assert.equal("malicious_extra" in result.metadata, false);
});
