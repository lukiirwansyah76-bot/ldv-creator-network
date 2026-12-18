import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { storeOAuthTransaction, consumeOAuthTransaction } from "./auth-oauth-transaction-store.mjs";

const callback = "https://api.example.test/auth/callback";
const state = "s".repeat(43);
const nonce = "n".repeat(43);
const verifier = "v".repeat(64);
const now = 1_800_000_000_000;

class MemoryAtomicStore {
  #records = new Map();
  async putIfAbsent(key, value) {
    if (this.#records.has(key)) return false;
    this.#records.set(key, structuredClone(value));
    return true;
  }
  async consumeOnce(key) {
    const value = this.#records.get(key);
    if (value === undefined) return null;
    this.#records.delete(key);
    return value;
  }
  get size() { return this.#records.size; }
}

function transaction(overrides = {}) {
  return { state, nonce, codeVerifier: verifier, ...overrides };
}
function callbackUrl(query = "code=auth-code&state=" + state) {
  return callback + "?" + query;
}
async function save(store, overrides = {}) {
  return storeOAuthTransaction(store, transaction(), {
    redirectUri: callback, now, ttlSeconds: 300, cryptoImpl: webcrypto, ...overrides
  });
}

test("stores a bounded transaction without persisting raw state", async () => {
  const store = new MemoryAtomicStore();
  const saved = await save(store);
  assert.equal(saved.state, state);
  assert.equal(saved.expiresAt, now + 300_000);
  assert.equal(store.size, 1);
});

test("rejects invalid TTL and redirect URI", async () => {
  const store = new MemoryAtomicStore();
  await assert.rejects(save(store, { ttlSeconds: 0 }), /lifetime/);
  await assert.rejects(save(store, { ttlSeconds: 601 }), /lifetime/);
  await assert.rejects(save(store, { redirectUri: "http://api.example.test/callback" }), /redirect/);
});

test("rejects transaction with weak state or verifier", async () => {
  const store = new MemoryAtomicStore();
  await assert.rejects(storeOAuthTransaction(store, transaction({ state: "weak" }), {
    redirectUri: callback, now, cryptoImpl: webcrypto
  }), /invalid_oauth_transaction/);
  await assert.rejects(storeOAuthTransaction(store, transaction({ codeVerifier: "short" }), {
    redirectUri: callback, now, cryptoImpl: webcrypto
  }), /invalid_oauth_transaction/);
});

test("consumes a valid callback and returns the bound verifier and nonce", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  const result = await consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: callback, now: now + 1, cryptoImpl: webcrypto
  });
  assert.deepEqual(result, {
    code: "auth-code", nonce, codeVerifier: verifier, redirectUri: callback,
    createdAt: now, expiresAt: now + 300_000
  });
  assert.equal(store.size, 0);
});

test("rejects missing, malformed, duplicate and unknown state", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl("code=x"), {
    expectedCallbackUrl: callback, now, cryptoImpl: webcrypto
  }), /state_invalid/);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl("code=x&state=" + state + "&state=" + state), {
    expectedCallbackUrl: callback, now, cryptoImpl: webcrypto
  }), /state_invalid/);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl("code=x&state=" + "z".repeat(43)), {
    expectedCallbackUrl: callback, now, cryptoImpl: webcrypto
  }), /missing_or_replayed/);
});

test("rejects expired transaction after consuming it", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: callback, now: now + 300_000, cryptoImpl: webcrypto
  }), /expired_or_invalid/);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: callback, now: now + 300_001, cryptoImpl: webcrypto
  }), /missing_or_replayed/);
});

test("callback transaction is one-time and cannot be replayed", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  const options = { expectedCallbackUrl: callback, now: now + 1, cryptoImpl: webcrypto };
  await consumeOAuthTransaction(store, callbackUrl(), options);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), options), /missing_or_replayed/);
});

test("two concurrent callbacks can consume the same state only once", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  const options = { expectedCallbackUrl: callback, now: now + 1, cryptoImpl: webcrypto };
  const results = await Promise.allSettled([
    consumeOAuthTransaction(store, callbackUrl(), options),
    consumeOAuthTransaction(store, callbackUrl(), options)
  ]);
  assert.equal(results.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(results.filter(item => item.status === "rejected").length, 1);
});

test("stored redirect URI must match the configured callback", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: "https://other.example.test/auth/callback",
    now: now + 1, cryptoImpl: webcrypto
  }), /redirect_mismatch/);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: callback, now: now + 2, cryptoImpl: webcrypto
  }), /missing_or_replayed/);
});

test("provider error consumes the transaction and exposes no description", async () => {
  const store = new MemoryAtomicStore();
  await save(store);
  await assert.rejects(consumeOAuthTransaction(store,
    callbackUrl("error=access_denied&error_description=private-detail&state=" + state), {
      expectedCallbackUrl: callback, now: now + 1, cryptoImpl: webcrypto
    }), /authorization_failed/);
  await assert.rejects(consumeOAuthTransaction(store, callbackUrl(), {
    expectedCallbackUrl: callback, now: now + 2, cryptoImpl: webcrypto
  }), /missing_or_replayed/);
});

test("concurrent insert cannot overwrite an existing state record", async () => {
  const store = new MemoryAtomicStore();
  const attempts = await Promise.allSettled([save(store), save(store)]);
  assert.equal(attempts.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(item => item.status === "rejected").length, 1);
  assert.equal(store.size, 1);
});
