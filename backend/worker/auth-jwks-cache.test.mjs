import test from "node:test";
import assert from "node:assert/strict";
import { JwksResolver } from "./auth-jwks-cache.mjs";

const key = (kid, extra = {}) => ({
  kty: "RSA", use: "sig", alg: "RS256", kid,
  n: "AQAB", e: "AQAB", key_ops: ["verify"], ...extra
});
const response = (payload, status = 200, headers = { "content-type": "application/json" }) => ({
  status, redirected: false,
  headers: { get: name => headers[name.toLowerCase()] ?? null },
  text: async () => typeof payload === "string" ? payload : JSON.stringify(payload)
});
function setup({ payload = { keys: [key("old")] }, ttlSeconds = 60, host = "auth.example.test" } = {}) {
  let now = 1_000_000;
  let calls = 0;
  let nextResponse = response(payload);
  let shouldFail = false;
  const resolver = new JwksResolver({
    jwksUrl: `https://${host}/.well-known/jwks.json`,
    allowedHosts: [host],
    ttlSeconds,
    now: () => now,
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url, `https://${host}/.well-known/jwks.json`);
      assert.equal(options.redirect, "error");
      if (shouldFail) throw new Error("simulated network failure");
      return nextResponse;
    }
  });
  return {
    resolver,
    get calls() { return calls; },
    setNow(value) { now = value; },
    setResponse(value) { nextResponse = value; },
    fail() { shouldFail = true; },
    recover() { shouldFail = false; }
  };
}

test("fetches configured JWKS and returns a sanitized verification key", async () => {
  const s = setup();
  const found = await s.resolver.getSigningKey("old");
  assert.equal(found.kid, "old");
  assert.deepEqual(found.key_ops, ["verify"]);
  assert.equal("d" in found, false);
  assert.equal(s.calls, 1);
});

test("fresh cache avoids a network request for a known key", async () => {
  const s = setup();
  await s.resolver.getSigningKey("old");
  await s.resolver.getSigningKey("old");
  assert.equal(s.calls, 1);
});

test("expired cache refreshes before returning a key", async () => {
  const s = setup();
  await s.resolver.getSigningKey("old");
  s.setNow(1_061_000);
  s.setResponse(response({ keys: [key("old"), key("new")] }));
  assert.equal((await s.resolver.getSigningKey("new")).kid, "new");
  assert.equal(s.calls, 2);
});

test("unknown kid forces refresh and accepts a rotated key", async () => {
  const s = setup();
  await s.resolver.getSigningKey("old");
  s.setResponse(response({ keys: [key("new")] }));
  assert.equal((await s.resolver.getSigningKey("new")).kid, "new");
  assert.equal(s.calls, 2);
});

test("unknown kid is rejected if refresh does not contain it", async () => {
  const s = setup();
  await assert.rejects(s.resolver.getSigningKey("missing"), /Unable to resolve/);
  assert.equal(s.calls, 1);
});

test("network failure cannot use an expired stale cache", async () => {
  const s = setup();
  await s.resolver.getSigningKey("old");
  s.setNow(1_061_000);
  s.fail();
  await assert.rejects(s.resolver.getSigningKey("old"), /Unable to resolve/);
  assert.equal(s.calls, 2);
});

test("network failure for unknown kid fails closed even while cache is fresh", async () => {
  const s = setup();
  await s.resolver.getSigningKey("old");
  s.fail();
  await assert.rejects(s.resolver.getSigningKey("new"), /Unable to resolve/);
  assert.equal(s.calls, 2);
});

test("rejects non-HTTPS URL and hosts outside explicit allowlist", () => {
  assert.throws(() => new JwksResolver({
    jwksUrl: "http://auth.example.test/jwks", allowedHosts: ["auth.example.test"]
  }), /HTTPS/);
  assert.throws(() => new JwksResolver({
    jwksUrl: "https://evil.example/jwks", allowedHosts: ["auth.example.test"]
  }), /HTTPS/);
});

test("rejects redirects, non-200 responses and unexpected content types", async () => {
  for (const bad of [
    { status: 302, redirected: true, headers: { get: () => "application/json" }, text: async () => "{}" },
    response({ keys: [key("old")] }, 503),
    response({ keys: [key("old")] }, 200, { "content-type": "text/html" })
  ]) {
    const s = setup();
    s.setResponse(bad);
    await assert.rejects(s.resolver.getSigningKey("old"), /Unable to resolve/);
  }
});

test("rejects malformed JSON, empty key sets and duplicate kids", async () => {
  for (const payload of ["not-json", { keys: [] }, { keys: [key("dup"), key("dup")] }]) {
    const s = setup();
    s.setResponse(response(payload));
    await assert.rejects(s.resolver.getSigningKey("old"), /Unable to resolve/);
  }
});

test("rejects non-RSA, non-signing, private or unsupported keys", async () => {
  const invalid = [
    key("old", { kty: "EC" }),
    key("old", { use: "enc" }),
    key("old", { alg: "RS512" }),
    key("old", { d: "private-material" }),
    key("old", { key_ops: ["sign"] })
  ];
  for (const item of invalid) {
    const s = setup();
    s.setResponse(response({ keys: [item] }));
    await assert.rejects(s.resolver.getSigningKey("old"), /Unable to resolve/);
  }
});

test("rejects oversized JWKS responses", async () => {
  const s = setup();
  s.setResponse({
    status: 200, redirected: false,
    headers: { get: name => name === "content-type" ? "application/json" : null },
    text: async () => " ".repeat(65 * 1024)
  });
  await assert.rejects(s.resolver.getSigningKey("old"), /Unable to resolve/);
});

test("rejects invalid TTL and malformed key identifiers", async () => {
  assert.throws(() => new JwksResolver({
    jwksUrl: "https://auth.example.test/jwks",
    allowedHosts: ["auth.example.test"], ttlSeconds: 3601
  }), /TTL/);
  const s = setup();
  await assert.rejects(s.resolver.getSigningKey(""), /key ID/);
});


test("coalesces concurrent initial requests into one fetch", async () => {
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const resolver = new JwksResolver({
    jwksUrl: "https://auth.example.test/jwks",
    allowedHosts: ["auth.example.test"],
    fetcher: async () => {
      calls++;
      await gate;
      return response({ keys: [key("shared")] });
    }
  });
  const first = resolver.getSigningKey("shared");
  const second = resolver.getSigningKey("shared");
  await Promise.resolve();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.kid, "shared");
  assert.equal(b.kid, "shared");
  assert.equal(calls, 1);
});
