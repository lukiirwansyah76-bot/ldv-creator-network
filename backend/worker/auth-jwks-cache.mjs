/**
 * Isolated, fail-closed JWKS resolver for a preconfigured trusted provider URL.
 * No URL is accepted from JWT headers/claims or request parameters.
 */
const MAX_JWKS_BYTES = 64 * 1024;
const MAX_JWKS_KEYS = 32;

function validateConfig({ jwksUrl, allowedHosts, ttlSeconds = 300, now = () => Date.now(), fetcher = globalThis.fetch }) {
  if (typeof jwksUrl !== "string" || !Array.isArray(allowedHosts) || allowedHosts.length === 0) {
    throw new TypeError("JWKS URL and explicit host allowlist are required");
  }
  let url;
  try { url = new URL(jwksUrl); } catch { throw new TypeError("Invalid JWKS URL"); }
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search ||
      !allowedHosts.includes(url.hostname)) {
    throw new TypeError("JWKS URL must be HTTPS on an explicitly allowed host");
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 3600) {
    throw new TypeError("JWKS TTL must be between 1 and 3600 seconds");
  }
  if (typeof now !== "function" || typeof fetcher !== "function") {
    throw new TypeError("Clock and fetcher must be functions");
  }
  return { url: url.toString(), ttlMs: ttlSeconds * 1000, now, fetcher };
}

function sanitizeJwks(payload) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.keys) ||
      payload.keys.length === 0 || payload.keys.length > MAX_JWKS_KEYS) {
    throw new Error("Invalid JWKS key set");
  }
  const byKid = new Map();
  for (const key of payload.keys) {
    if (!key || typeof key !== "object" || key.kty !== "RSA" ||
        key.use !== "sig" || key.alg !== "RS256" || key.key_ops !== undefined &&
        (!Array.isArray(key.key_ops) || !key.key_ops.includes("verify")) ||
        typeof key.kid !== "string" || key.kid.length < 1 || key.kid.length > 256 ||
        typeof key.n !== "string" || typeof key.e !== "string" ||
        Object.hasOwn(key, "d") || Object.hasOwn(key, "p") || Object.hasOwn(key, "q")) {
      throw new Error("JWKS contains an unsupported or unsafe signing key");
    }
    if (byKid.has(key.kid)) throw new Error("JWKS contains duplicate key IDs");
    byKid.set(key.kid, Object.freeze({
      kty: "RSA", use: "sig", alg: "RS256", kid: key.kid,
      n: key.n, e: key.e, key_ops: ["verify"], ext: true
    }));
  }
  return byKid;
}

export class JwksResolver {
  #config;
  #keys = null;
  #expiresAt = 0;
  #inFlight = null;

  constructor(config) {
    this.#config = validateConfig(config);
  }

  async #refresh() {
    if (this.#inFlight) return this.#inFlight;
    this.#inFlight = (async () => {
      const response = await this.#config.fetcher(this.#config.url, {
        method: "GET",
        headers: { accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(5000)
      });
      if (!response || response.status !== 200 || response.redirected) {
        throw new Error("JWKS endpoint did not return a direct 200 response");
      }
      const contentType = response.headers?.get?.("content-type") || "";
      const mediaType = contentType.split(";")[0].trim().toLowerCase();
      if (mediaType !== "application/json" && mediaType !== "application/jwk-set+json") {
        throw new Error("JWKS endpoint returned an unexpected content type");
      }
      const declaredLength = Number(response.headers?.get?.("content-length"));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_JWKS_BYTES) {
        throw new Error("JWKS response is too large");
      }
      const body = await response.text();
      if (new TextEncoder().encode(body).byteLength > MAX_JWKS_BYTES) {
        throw new Error("JWKS response is too large");
      }
      const keys = sanitizeJwks(JSON.parse(body));
      this.#keys = keys;
      this.#expiresAt = this.#config.now() + this.#config.ttlMs;
      return keys;
    })();
    try {
      return await this.#inFlight;
    } finally {
      this.#inFlight = null;
    }
  }

  async getSigningKey(kid) {
    if (typeof kid !== "string" || kid.length < 1 || kid.length > 256) {
      throw new TypeError("A valid key ID is required");
    }
    const fresh = this.#keys !== null && this.#config.now() < this.#expiresAt;
    if (fresh && this.#keys.has(kid)) return this.#keys.get(kid);

    // Refresh on expiry and once immediately for an unknown kid to detect rotation.
    try {
      const keys = await this.#refresh();
      const key = keys.get(kid);
      if (!key) throw new Error("Signing key ID is not present in trusted JWKS");
      return key;
    } catch (error) {
      // A fresh cached matching key may be used if the refresh failed for another kid.
      if (fresh && this.#keys?.has(kid)) return this.#keys.get(kid);
      throw new Error("Unable to resolve a trusted signing key", { cause: error });
    }
  }

  get cacheExpiresAt() {
    return this.#expiresAt;
  }
}
