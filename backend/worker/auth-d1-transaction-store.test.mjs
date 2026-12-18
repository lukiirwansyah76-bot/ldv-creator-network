import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { D1OAuthTransactionStore } from "./auth-d1-transaction-store.mjs";

const key = Buffer.from(Array.from({length:32}, (_,i)=>i+1)).toString("base64");
const hash = "a".repeat(64);
const record = {
  nonce: "n".repeat(43), codeVerifier: "v".repeat(64),
  redirectUri: "https://api.example.test/auth/callback",
  createdAt: 1_800_000_000_000, expiresAt: 1_800_000_300_000
};

class FakeD1 {
  rows = new Map();
  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async all() {
        if (sql.startsWith("DELETE FROM oauth_transactions")) {
          const [now, limit] = values;
          const expired = [...db.rows.entries()]
            .filter(([, row]) => row.expiresAt <= now)
            .sort((a, b) => a[1].expiresAt - b[1].expiresAt)
            .slice(0, limit);
          for (const [stateHash] of expired) db.rows.delete(stateHash);
          return { results: expired.map(([stateHash]) => ({ state_hash: stateHash })) };
        }
        throw new Error("unexpected_sql");
      },
      async first() {
        if (sql.startsWith("INSERT INTO oauth_transactions")) {
          const [stateHash, iv, ciphertext, createdAt, expiresAt] = values;
          if (db.rows.has(stateHash)) return null;
          db.rows.set(stateHash, {iv,ciphertext,createdAt,expiresAt});
          return {state_hash:stateHash};
        }
        if (sql.startsWith("DELETE FROM oauth_transactions")) {
          const [stateHash] = values;
          const row = db.rows.get(stateHash);
          if (!row) return null;
          db.rows.delete(stateHash);
          return {iv:row.iv,ciphertext:row.ciphertext};
        }
        throw new Error("unexpected_sql");
      }
    };
  }
}

test("stores encrypted payload and consumes/decrypts it once", async () => {
  const db = new FakeD1();
  const store = new D1OAuthTransactionStore(db, key, {cryptoImpl:webcrypto});
  assert.equal(await store.putIfAbsent(hash, record), true);
  const stored = db.rows.get(hash);
  assert.ok(stored);
  assert.equal(stored.ciphertext.includes(record.codeVerifier), false);
  assert.deepEqual(await store.consumeOnce(hash), record);
  assert.equal(await store.consumeOnce(hash), null);
});

test("insert-if-absent never overwrites a transaction", async () => {
  const db = new FakeD1();
  const store = new D1OAuthTransactionStore(db, key, {cryptoImpl:webcrypto});
  assert.equal(await store.putIfAbsent(hash, record), true);
  const changed = {...record, codeVerifier:"x".repeat(64)};
  assert.equal(await store.putIfAbsent(hash, changed), false);
  assert.deepEqual(await store.consumeOnce(hash), record);
});

test("concurrent consumers can retrieve the record only once", async () => {
  const db = new FakeD1();
  const store = new D1OAuthTransactionStore(db, key, {cryptoImpl:webcrypto});
  await store.putIfAbsent(hash, record);
  const results = await Promise.all([
    store.consumeOnce(hash), store.consumeOnce(hash)
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(results.filter(value=>value===null).length, 1);
});

test("rejects malformed key and state hash", async () => {
  assert.throws(() => new D1OAuthTransactionStore(new FakeD1(), "bad", {cryptoImpl:webcrypto}), /encryption_key/);
  const store = new D1OAuthTransactionStore(new FakeD1(), key, {cryptoImpl:webcrypto});
  await assert.rejects(store.putIfAbsent("not-a-hash", record), /state_hash/);
  await assert.rejects(store.consumeOnce("not-a-hash"), /state_hash/);
});

test("ciphertext tampering fails closed", async () => {
  const db = new FakeD1();
  const store = new D1OAuthTransactionStore(db, key, {cryptoImpl:webcrypto});
  await store.putIfAbsent(hash, record);
  db.rows.get(hash).ciphertext = Buffer.from("tampered").toString("base64");
  await assert.rejects(store.consumeOnce(hash));
  assert.equal(db.rows.has(hash), false);
});

test("expired transaction cleanup is bounded and validates limits", async () => {
  const db = new FakeD1();
  const store = new D1OAuthTransactionStore(db, key, {cryptoImpl:webcrypto});
  const now = 1_800_000_500_000;
  const expiredA = {...record, createdAt: now - 5000, expiresAt: now - 3000};
  const expiredB = {...record, createdAt: now - 4000, expiresAt: now - 2000};
  const live = {...record, createdAt: now, expiresAt: now + 300000};
  await store.putIfAbsent("b".repeat(64), expiredA);
  await store.putIfAbsent("c".repeat(64), expiredB);
  await store.putIfAbsent("d".repeat(64), live);
  assert.equal(await store.deleteExpired(now, 1), 1);
  assert.equal(db.rows.size, 2);
  assert.equal(await store.deleteExpired(now, 100), 1);
  assert.equal(db.rows.has("d".repeat(64)), true);
  await assert.rejects(store.deleteExpired(now, 0), /cleanup_bounds/);
  await assert.rejects(store.deleteExpired(now, 1001), /cleanup_bounds/);
});
