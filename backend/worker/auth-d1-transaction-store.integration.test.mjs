import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";

const port = 8791;
const baseUrl = "http://127.0.0.1:" + port;
const key = randomBytes(32).toString("base64");
const keyRing = JSON.stringify({v1:key});

async function waitForServer(child) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("wrangler_exited_" + child.exitCode);
    try {
      const response = await fetch(baseUrl, { method: "GET" });
      if (response.status === 405) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error("wrangler_local_server_timeout");
}
async function post(path, body) {
  const response = await fetch(baseUrl + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  });
  assert.equal(response.status, 200);
  return response.json();
}
test("D1 OAuth adapter works against the real local Wrangler D1 binding", { timeout: 90000 }, async t => {
  const child = spawn("npx", [
    "--yes", "wrangler@4", "dev", "--local", "--config", "wrangler.d1-test.toml",
    "--ip", "127.0.0.1", "--port", String(port), "--var", "OAUTH_TRANSACTION_ENCRYPTION_KEYS:" + keyRing,
    "--var", "OAUTH_TRANSACTION_ACTIVE_KEY_ID:v1"
  ], { stdio: "ignore" });
  t.after(() => { if (child.exitCode === null) child.kill("SIGTERM"); });
  await waitForServer(child);
  const stateHash = randomBytes(32).toString("hex");
  const record = {
    nonce: randomBytes(32).toString("base64url"),
    codeVerifier: randomBytes(48).toString("base64url"),
    redirectUri: "https://api.example.test/auth/callback",
    createdAt: Date.now(), expiresAt: Date.now() + 300000
  };
  assert.deepEqual(await post("/test/put", { stateHash, record }), { inserted: true });
  assert.deepEqual(await post("/test/inspect", { stateHash, needle: record.codeVerifier }), { exists: true, keyId: "v1", containsPlaintext: false });
  assert.deepEqual(await post("/test/put", { stateHash, record: { ...record, codeVerifier: "x".repeat(64) } }), { inserted: false });
  const consumed = await Promise.all([post("/test/consume", { stateHash }), post("/test/consume", { stateHash })]);
  assert.equal(consumed.filter(item => item.record !== null).length, 1);
  assert.equal(consumed.filter(item => item.record === null).length, 1);
  assert.deepEqual(consumed.find(item => item.record)?.record, record);
  assert.deepEqual(await post("/test/inspect", { stateHash, needle: record.codeVerifier }), { exists: false, keyId: null, containsPlaintext: false });

  const expiredHash = randomBytes(32).toString("hex");
  const cleanupNow = Date.now();
  const expiredRecord = {
    nonce: randomBytes(32).toString("base64url"),
    codeVerifier: randomBytes(48).toString("base64url"),
    redirectUri: "https://api.example.test/auth/callback",
    createdAt: cleanupNow - 60000, expiresAt: cleanupNow - 30000
  };
  assert.deepEqual(await post("/test/put", { stateHash: expiredHash, record: expiredRecord }), { inserted: true });
  assert.deepEqual(await post("/test/cleanup", { now: cleanupNow, limit: 10 }), { deleted: 1 });
  assert.deepEqual(await post("/test/inspect", { stateHash: expiredHash, needle: expiredRecord.codeVerifier }), { exists: false, keyId: null, containsPlaintext: false });
});
