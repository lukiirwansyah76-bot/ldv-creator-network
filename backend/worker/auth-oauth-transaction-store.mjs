import { validateOAuthCallback } from "./auth-oauth-pkce.mjs";

const DEFAULT_TTL_SECONDS = 300;
const MAX_TTL_SECONDS = 600;

function validState(value) {
  return typeof value === "string" && value.length >= 32 && value.length <= 256 &&
    /^[A-Za-z0-9_-]+$/.test(value);
}

function validateStore(store) {
  if (!store || typeof store.putIfAbsent !== "function" ||
      typeof store.consumeOnce !== "function") {
    throw new TypeError("atomic_oauth_transaction_store_required");
  }
}

function validateRedirectUri(value) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError("invalid_oauth_redirect_uri"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new TypeError("invalid_oauth_redirect_uri");
  }
  return url.toString();
}

function validateClockAndTtl(now, ttlSeconds) {
  if (!Number.isSafeInteger(now) || now < 0 ||
      !Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > MAX_TTL_SECONDS) {
    throw new TypeError("invalid_oauth_transaction_lifetime");
  }
}

async function stateKey(state, cryptoImpl) {
  if (!cryptoImpl?.subtle) throw new TypeError("web_crypto_required");
  const digest = await cryptoImpl.subtle.digest("SHA-256", new TextEncoder().encode(state));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Store a PKCE transaction using a storage adapter whose putIfAbsent and
 * consumeOnce operations are atomic across all Worker isolates.
 *
 * The state is hashed for the storage key. The raw state is not persisted.
 * This helper deliberately does not provide a production storage adapter.
 */
export async function storeOAuthTransaction(store, transaction, {
  redirectUri, now = Date.now(), ttlSeconds = DEFAULT_TTL_SECONDS,
  cryptoImpl = globalThis.crypto
} = {}) {
  validateStore(store);
  validateClockAndTtl(now, ttlSeconds);
  const callback = validateRedirectUri(redirectUri);
  if (!transaction || !validState(transaction.state) ||
      typeof transaction.nonce !== "string" || transaction.nonce.length < 32 ||
      transaction.nonce.length > 256 ||
      typeof transaction.codeVerifier !== "string" ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(transaction.codeVerifier)) {
    throw new TypeError("invalid_oauth_transaction");
  }

  const key = await stateKey(transaction.state, cryptoImpl);
  const record = Object.freeze({
    nonce: transaction.nonce,
    codeVerifier: transaction.codeVerifier,
    redirectUri: callback,
    createdAt: now,
    expiresAt: now + ttlSeconds * 1000
  });
  const inserted = await store.putIfAbsent(key, record);
  if (inserted !== true) throw new Error("oauth_transaction_collision");
  return Object.freeze({ state: transaction.state, expiresAt: record.expiresAt });
}

/**
 * Atomically consumes the transaction before validating its age or callback.
 * A failed/expired callback therefore cannot be retried with the same state.
 *
 * Production adapters MUST implement consumeOnce as an atomic compare-and-
 * delete (or equivalent transaction) shared by every Worker isolate.
 */
export async function consumeOAuthTransaction(store, callbackUrl, {
  expectedCallbackUrl, now = Date.now(), cryptoImpl = globalThis.crypto
} = {}) {
  validateStore(store);
  if (!Number.isSafeInteger(now) || now < 0 ||
      typeof expectedCallbackUrl !== "string") {
    throw new TypeError("invalid_oauth_callback_configuration");
  }
  let callback;
  try { callback = new URL(callbackUrl); } catch { throw new Error("invalid_oauth_callback_url"); }
  const states = callback.searchParams.getAll("state");
  if (states.length !== 1 || !validState(states[0])) {
    throw new Error("oauth_callback_state_invalid");
  }

  const key = await stateKey(states[0], cryptoImpl);
  const record = await store.consumeOnce(key);
  if (!record) throw new Error("oauth_transaction_missing_or_replayed");

  // Consume first, then validate: expiry, bad callback shape, or provider
  // errors all burn the transaction and cannot be replayed.
  if (!Number.isSafeInteger(record.createdAt) || !Number.isSafeInteger(record.expiresAt) ||
      record.expiresAt <= now || record.createdAt > now ||
      record.expiresAt <= record.createdAt ||
      typeof record.nonce !== "string" || record.nonce.length < 32 ||
      typeof record.codeVerifier !== "string" ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(record.codeVerifier)) {
    throw new Error("oauth_transaction_expired_or_invalid");
  }

  const expected = validateRedirectUri(expectedCallbackUrl);
  if (record.redirectUri !== expected) throw new Error("oauth_transaction_redirect_mismatch");
  const result = validateOAuthCallback(callbackUrl, {
    expectedCallbackUrl: expected,
    expectedState: states[0]
  });
  if (!result.ok) throw new Error("oauth_provider_authorization_failed");

  return Object.freeze({
    code: result.code,
    nonce: record.nonce,
    codeVerifier: record.codeVerifier,
    redirectUri: record.redirectUri,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt
  });
}
