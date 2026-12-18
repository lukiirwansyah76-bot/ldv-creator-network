import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyAuthKitSessionTokenWithResolver } from "./auth-token-verify-with-jwks.mjs";

const issuer = "https://api.workos.com/user_management/client_synthetic";
const clientId = "client_synthetic";
const now = 1_800_000_000;
const encoder = new TextEncoder();
const encode = value => Buffer.from(encoder.encode(JSON.stringify(value))).toString("base64url");
const pair = await webcrypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: "SHA-256" },
  true, ["sign", "verify"]
);
const publicJwk = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
Object.assign(publicJwk, { kid: "synthetic-key", use: "sig", alg: "RS256", key_ops: ["verify"] });

async function makeToken({ kid = "synthetic-key", alg = "RS256", claims = {} } = {}) {
  const head = encode({ alg, typ: "JWT", kid });
  const body = encode({
    iss: issuer, sub: "creator_synthetic", sid: "session_synthetic",
    client_id: clientId, iat: now - 10, exp: now + 300, ...claims
  });
  const input = head + "." + body;
  const sig = await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, encoder.encode(input));
  return input + "." + Buffer.from(sig).toString("base64url");
}
function resolverFor(key = publicJwk) {
  const requested = [];
  return {
    requested,
    resolver: { getSigningKey: async kid => {
      requested.push(kid);
      if (kid !== key.kid) throw new Error("key_not_found");
      return key;
    } }
  };
}

test("verifies token using key resolved by the isolated JWKS resolver", async () => {
  const token = await makeToken();
  const r = resolverFor();
  const claims = await verifyAuthKitSessionTokenWithResolver(token, {
    issuer, clientId, resolver: r.resolver, now
  });
  assert.equal(claims.sub, "creator_synthetic");
  assert.deepEqual(r.requested, ["synthetic-key"]);
});

test("rejects unknown kid and does not bypass resolver failure", async () => {
  const token = await makeToken({ kid: "attacker-kid" });
  const r = resolverFor();
  await assert.rejects(() => verifyAuthKitSessionTokenWithResolver(token, {
    issuer, clientId, resolver: r.resolver, now
  }), /key_not_found/);
  assert.deepEqual(r.requested, ["attacker-kid"]);
});

test("rejects unsupported algorithm before asking resolver for a key", async () => {
  const token = await makeToken({ alg: "none" });
  const r = resolverFor();
  await assert.rejects(() => verifyAuthKitSessionTokenWithResolver(token, {
    issuer, clientId, resolver: r.resolver, now
  }), /invalid_token_header/);
  assert.deepEqual(r.requested, []);
});

test("retains issuer, client and expiry validation after key resolution", async () => {
  const cases = [
    [{ iss: "https://evil.example" }, /invalid_issuer/],
    [{ client_id: "other-client" }, /invalid_client/],
    [{ exp: now }, /token_expired/]
  ];
  for (const [claims, expected] of cases) {
    const token = await makeToken({ claims });
    const r = resolverFor();
    await assert.rejects(() => verifyAuthKitSessionTokenWithResolver(token, {
      issuer, clientId, resolver: r.resolver, now
    }), expected);
  }
});

test("fails closed for missing resolver configuration and malformed token", async () => {
  await assert.rejects(() => verifyAuthKitSessionTokenWithResolver("a.b.c", {
    issuer, clientId
  }), /invalid_verifier_configuration/);
  const r = resolverFor();
  await assert.rejects(() => verifyAuthKitSessionTokenWithResolver("malformed", {
    issuer, clientId, resolver: r.resolver, now
  }), /invalid_token/);
});
