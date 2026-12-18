function decodeBase64(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(value)) {
    throw new TypeError("oauth_encryption_key_must_be_base64_32_bytes");
  }
  let binary;
  try { binary = atob(value); } catch { throw new TypeError("invalid_oauth_encryption_key"); }
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  if (bytes.length !== 32) throw new TypeError("oauth_encryption_key_must_be_32_bytes");
  return bytes;
}

function encodeBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function assertD1(db) {
  if (!db || typeof db.prepare !== "function") throw new TypeError("d1_binding_required");
}

/**
 * D1 adapter for the OAuth transaction store contract.
 * Requires OAUTH_TRANSACTION_ENCRYPTION_KEY: base64-encoded 32-byte AES-256 key.
 * D1's single-statement INSERT/DELETE RETURNING operations provide atomic
 * insert-if-absent and consume-once behavior; see the accompanying tests/docs.
 */
export class D1OAuthTransactionStore {
  #db;
  #keyPromise;
  #crypto;

  constructor(db, encryptionKeyBase64, { cryptoImpl = globalThis.crypto } = {}) {
    assertD1(db);
    if (!cryptoImpl?.subtle || typeof cryptoImpl.getRandomValues !== "function") {
      throw new TypeError("web_crypto_required");
    }
    this.#db = db;
    this.#crypto = cryptoImpl;
    const raw = decodeBase64(encryptionKeyBase64);
    this.#keyPromise = cryptoImpl.subtle.importKey(
      "raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]
    );
  }

  async #encrypt(record) {
    const iv = this.#crypto.getRandomValues(new Uint8Array(12));
    const key = await this.#keyPromise;
    const plaintext = new TextEncoder().encode(JSON.stringify(record));
    const ciphertext = await this.#crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return { iv: encodeBase64(iv), ciphertext: encodeBase64(new Uint8Array(ciphertext)) };
  }

  async #decrypt(row) {
    const key = await this.#keyPromise;
    const plaintext = await this.#crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Uint8Array.from(atob(row.iv), char => char.charCodeAt(0)) },
      key,
      Uint8Array.from(atob(row.ciphertext), char => char.charCodeAt(0))
    );
    const record = JSON.parse(new TextDecoder().decode(plaintext));
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error("oauth_transaction_payload_invalid");
    }
    return record;
  }

  async putIfAbsent(stateHash, record) {
    if (typeof stateHash !== "string" || !/^[a-f0-9]{64}$/.test(stateHash)) {
      throw new TypeError("invalid_oauth_state_hash");
    }
    const encrypted = await this.#encrypt(record);
    const row = await this.#db.prepare(
      "INSERT INTO oauth_transactions (state_hash, iv, ciphertext, created_at, expires_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(state_hash) DO NOTHING RETURNING state_hash"
    ).bind(stateHash, encrypted.iv, encrypted.ciphertext, record.createdAt, record.expiresAt).first();
    return row !== null;
  }

  /**
   * Bounded maintenance operation. Invoke from a separately authorized
   * scheduled Worker/maintenance job; never from a public request parameter.
   * Returns the number of expired rows removed.
   */
  async deleteExpired(now = Date.now(), limit = 100) {
    if (!Number.isSafeInteger(now) || now < 0 ||
        !Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new TypeError("invalid_oauth_cleanup_bounds");
    }
    const result = await this.#db.prepare(
      "DELETE FROM oauth_transactions WHERE state_hash IN (SELECT state_hash FROM oauth_transactions WHERE expires_at <= ? ORDER BY expires_at LIMIT ?) RETURNING state_hash"
    ).bind(now, limit).all();
    return result?.results?.length ?? 0;
  }

  async consumeOnce(stateHash) {
    if (typeof stateHash !== "string" || !/^[a-f0-9]{64}$/.test(stateHash)) {
      throw new TypeError("invalid_oauth_state_hash");
    }
    const row = await this.#db.prepare(
      "DELETE FROM oauth_transactions WHERE state_hash = ? RETURNING iv, ciphertext"
    ).bind(stateHash).first();
    if (row === null) return null;
    return this.#decrypt(row);
  }
}
