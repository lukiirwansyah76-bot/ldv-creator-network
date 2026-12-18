import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyAuthKitSessionToken } from "./auth-token-verify.mjs";

const ISSUER = "https://api.workos.com/user_management/client_test";
const CLIENT_ID = "client_test";
const NOW = 1_800_000_000;
const encoder = new TextEncoder();
const base64url = (bytes) => Buffer.from(bytes).toString("base64url");
const jsonPart = (value) => base64url(encoder.encode(JSON.stringify(value)));

const keyPair = await webcrypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
publicJwk.kid = "test-key-1";
publicJwk.use = "sig";
publicJwk.alg = "RS256";
const jwks = { keys: [publicJwk] };

async function tokenFor(payload = {}, header = {}) {
  const completeHeader = { alg: "RS256", typ: "JWT", kid: "test-key-1", ...header };
  const completePayload = {
    iss: ISSUER,
    sub: "user_test_123",
    sid: "session_test_123",
    client_id: CLIENT_ID,
    iat: NOW - 10,
    exp: NOW + 300,
    ...payload,
  };
  const input = jsonPart(completeHeader) + "." + jsonPart(completePayload);
  const signature = await webcrypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    keyPair.privateKey,
    encoder.encode(input)
  );
  return input + "." + base64url(signature);
}
const options = { issuer: ISSUER, clientId: CLIENT_ID, jwks, now: NOW };

test("accepts a valid synthetic AuthKit session token without aud", async () => {
  const token = await tokenFor({ role: "administrator", org_id: "org_untrusted" });
  const claims = await verifyAuthKitSessionToken(token, options);
  assert.equal(claims.sub, "user_test_123");
  // The verifier returns claims but does not grant the embedded role.
  assert.equal(claims.role, "administrator");
});

test("rejects a token signed by an unknown key id", async () => {
  const token = await tokenFor({}, { kid: "unknown-key" });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /signing_key_not_found/);
});

test("rejects a modified payload or invalid signature", async () => {
  const token = await tokenFor();
  const parts = token.split(".");
  parts[1] = jsonPart({ iss: ISSUER, sub: "attacker", sid: "session", client_id: CLIENT_ID, exp: NOW + 300 });
  await assert.rejects(() => verifyAuthKitSessionToken(parts.join("."), options), /invalid_signature/);
});

test("rejects wrong issuer", async () => {
  const token = await tokenFor({ iss: "https://attacker.example" });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /invalid_issuer/);
});

test("rejects wrong application client_id", async () => {
  const token = await tokenFor({ client_id: "client_other" });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /invalid_client/);
});

test("rejects expired tokens", async () => {
  const token = await tokenFor({ exp: NOW });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /token_expired/);
});

test("rejects tokens that are not yet valid", async () => {
  const token = await tokenFor({ nbf: NOW + 60 });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /token_not_yet_valid/);
});

test("rejects missing subject and session identifiers", async () => {
  const noSubject = await tokenFor({ sub: "" });
  await assert.rejects(() => verifyAuthKitSessionToken(noSubject, options), /invalid_subject/);
  const noSession = await tokenFor({ sid: "" });
  await assert.rejects(() => verifyAuthKitSessionToken(noSession, options), /invalid_session_id/);
});

test("rejects unsupported algorithms", async () => {
  const token = await tokenFor({}, { alg: "none" });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /invalid_token_header/);
});

test("rejects malformed tokens and oversized input", async () => {
  await assert.rejects(() => verifyAuthKitSessionToken("not.a.valid.token", options), /invalid_token/);
  await assert.rejects(() => verifyAuthKitSessionToken("x".repeat(17000), options), /invalid_token/);
});

test("requires an expected audience when a custom aud claim is present", async () => {
  const token = await tokenFor({ aud: "api.creator-network" });
  await assert.rejects(() => verifyAuthKitSessionToken(token, options), /unexpected_audience/);
  const accepted = await verifyAuthKitSessionToken(token, { ...options, expectedAudience: "api.creator-network" });
  assert.equal(accepted.aud, "api.creator-network");
  await assert.rejects(
    () => verifyAuthKitSessionToken(token, { ...options, expectedAudience: "other-api" }),
    /invalid_audience/
  );
});

test("fails closed when trusted verifier configuration is incomplete", async () => {
  const token = await tokenFor();
  await assert.rejects(
    () => verifyAuthKitSessionToken(token, { clientId: CLIENT_ID, jwks }),
    /invalid_verifier_configuration/
  );
});
