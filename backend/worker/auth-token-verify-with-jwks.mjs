import { verifyAuthKitSessionToken } from "./auth-token-verify.mjs";

function decodeHeader(segment) {
  if (typeof segment !== "string" || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new Error("invalid_token");
  }
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  try {
    return JSON.parse(new TextDecoder().decode(
      Uint8Array.from(atob(padded), character => character.charCodeAt(0))
    ));
  } catch {
    throw new Error("invalid_token");
  }
}

/**
 * Resolve a signing key from the separately configured resolver, then delegate
 * all cryptographic and claim validation to the existing verifier.
 * The untrusted JWT header contributes only a bounded kid lookup value.
 */
export async function verifyAuthKitSessionTokenWithResolver(token, {
  issuer,
  clientId,
  resolver,
  now,
  clockToleranceSeconds,
  expectedAudience
} = {}) {
  if (!issuer || !clientId || !resolver ||
      typeof resolver.getSigningKey !== "function") {
    throw new Error("invalid_verifier_configuration");
  }
  if (typeof token !== "string" || token.length > 16384) {
    throw new Error("invalid_token");
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) {
    throw new Error("invalid_token");
  }
  const header = decodeHeader(parts[0]);
  if (header.alg !== "RS256" || typeof header.kid !== "string" ||
      header.kid.length < 1 || header.kid.length > 256) {
    throw new Error("invalid_token_header");
  }

  // kid is only a lookup selector. It cannot influence the trusted JWKS URL.
  const signingKey = await resolver.getSigningKey(header.kid);
  return verifyAuthKitSessionToken(token, {
    issuer,
    clientId,
    jwks: { keys: [signingKey] },
    now,
    clockToleranceSeconds,
    expectedAudience
  });
}
