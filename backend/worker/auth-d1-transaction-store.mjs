function decodeBase64(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new TypeError("oauth_encryption_key_must_be_base64_32_bytes");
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
function validateKeyRing(keys, activeKeyId) {
  if (!keys || typeof keys !== "object" || Array.isArray(keys) || Object.getPrototypeOf(keys) !== Object.prototype) throw new TypeError("oauth_encryption_key_ring_required");
  const entries = Object.entries(keys);
  if (entries.length < 1 || entries.length > 5) throw new TypeError("oauth_encryption_key_ring_size_invalid");
  if (typeof activeKeyId !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(activeKeyId) || !Object.hasOwn(keys, activeKeyId)) throw new TypeError("oauth_active_encryption_key_id_invalid");
  const validated = new Map();
  for (const [keyId, encoded] of entries) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(keyId)) throw new TypeError("oauth_encryption_key_id_invalid");
    validated.set(keyId, decodeBase64(encoded));
  }
  return validated;
}
/**
 * D1 adapter for short-lived OAuth transactions.
 * keys maps server-configured key IDs to base64 AES-256 keys. activeKeyId is
 * used for writes; all configured keys remain available for old-row decrypt.
 */
export class D1OAuthTransactionStore {
  #db; #keys; #activeKeyId; #crypto;
  constructor(db, { keys, activeKeyId }, { cryptoImpl = globalThis.crypto } = {}) {
    assertD1(db);
    if (!cryptoImpl?.subtle || typeof cryptoImpl.getRandomValues !== "function") throw new TypeError("web_crypto_required");
    this.#db = db; this.#crypto = cryptoImpl; this.#activeKeyId = activeKeyId;
    const rawKeys = validateKeyRing(keys, activeKeyId);
    this.#keys = new Map([...rawKeys].map(([id, raw]) => [id, cryptoImpl.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"])]));
  }
  async #encrypt(record) {
    const iv = this.#crypto.getRandomValues(new Uint8Array(12));
    const key = await this.#keys.get(this.#activeKeyId);
    const plaintext = new TextEncoder().encode(JSON.stringify(record));
    const ciphertext = await this.#crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(this.#activeKeyId) }, key, plaintext);
    return { keyId: this.#activeKeyId, iv: encodeBase64(iv), ciphertext: encodeBase64(new Uint8Array(ciphertext)) };
  }
  async #decrypt(row) {
    if (typeof row.key_id !== "string" || !this.#keys.has(row.key_id)) throw new Error("oauth_transaction_encryption_key_unavailable");
    const key = await this.#keys.get(row.key_id);
    let iv, ciphertext;
    try {
      iv = Uint8Array.from(atob(row.iv), char => char.charCodeAt(0));
      ciphertext = Uint8Array.from(atob(row.ciphertext), char => char.charCodeAt(0));
    } catch { throw new Error("oauth_transaction_ciphertext_invalid"); }
    if (iv.length !== 12 || ciphertext.length < 17 || ciphertext.length > 16384) throw new Error("oauth_transaction_ciphertext_invalid");
    const plaintext = await this.#crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(row.key_id) }, key, ciphertext);
    const record = JSON.parse(new TextDecoder().decode(plaintext));
    if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("oauth_transaction_payload_invalid");
    return record;
  }
  async putIfAbsent(stateHash, record) {
    if (typeof stateHash !== "string" || !/^[a-f0-9]{64}$/.test(stateHash)) throw new TypeError("invalid_oauth_state_hash");
    const encrypted = await this.#encrypt(record);
    const row = await this.#db.prepare("INSERT INTO oauth_transactions (state_hash, key_id, iv, ciphertext, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(state_hash) DO NOTHING RETURNING state_hash").bind(stateHash, encrypted.keyId, encrypted.iv, encrypted.ciphertext, record.createdAt, record.expiresAt).first();
    return row !== null;
  }
  /** Bounded server-side maintenance only; never expose through public request parameters. */
  async deleteExpired(now = Date.now(), limit = 100) {
    if (!Number.isSafeInteger(now) || now < 0 || !Number.isInteger(limit) || limit < 1 || limit > 1000) throw new TypeError("invalid_oauth_cleanup_bounds");
    const result = await this.#db.prepare("DELETE FROM oauth_transactions WHERE state_hash IN (SELECT state_hash FROM oauth_transactions WHERE expires_at <= ? ORDER BY expires_at LIMIT ?) RETURNING state_hash").bind(now, limit).all();
    return result?.results?.length ?? 0;
  }
  async consumeOnce(stateHash) {
    if (typeof stateHash !== "string" || !/^[a-f0-9]{64}$/.test(stateHash)) throw new TypeError("invalid_oauth_state_hash");
    const row = await this.#db.prepare("DELETE FROM oauth_transactions WHERE state_hash = ? RETURNING key_id, iv, ciphertext").bind(stateHash).first();
    if (row === null) return null;
    return this.#decrypt(row);
  }
}
