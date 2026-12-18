const textEncoder = new TextEncoder();

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]*$/.test(value)) {
    throw new Error("invalid_token_encoding");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJsonSegment(segment) {
  const bytes = decodeBase64Url(segment);
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Verify an AuthKit session JWT against an already trusted JWKS document.
 * This module deliberately does not fetch discovery metadata or JWKS itself.
 * The caller must obtain those from the configured provider environment,
 * not from values supplied by an unverified token.
 */
export async function verifyAuthKitSessionToken(token, options) {
  const {
    issuer,
    clientId,
    jwks,
    now = Math.floor(Date.now() / 1000),
    clockToleranceSeconds = 0,
    expectedAudience,
  } = options || {};

  if (!issuer || !clientId || !jwks || !Array.isArray(jwks.keys)) {
    throw new Error("invalid_verifier_configuration");
  }
  if (typeof token !== "string" || token.length > 16384) {
    throw new Error("invalid_token");
  }

  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error("invalid_token");
  }

  let header;
  let payload;
  try {
    header = decodeJsonSegment(parts[0]);
    payload = decodeJsonSegment(parts[1]);
  } catch {
    throw new Error("invalid_token");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("invalid_token_header");
  }

  const jwk = jwks.keys.find((candidate) =>
    candidate && candidate.kid === header.kid &&
    candidate.kty === "RSA" &&
    (!candidate.use || candidate.use === "sig") &&
    (!candidate.alg || candidate.alg === "RS256") &&
    (!candidate.key_ops || candidate.key_ops.includes("verify"))
  );
  if (!jwk) throw new Error("signing_key_not_found");

  let key;
  let signature;
  try {
    key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    signature = decodeBase64Url(parts[2]);
  } catch {
    throw new Error("invalid_signing_key_or_signature");
  }

  const signingInput = textEncoder.encode(parts[0] + "." + parts[1]);
  const validSignature = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    signature,
    signingInput
  );
  if (!validSignature) throw new Error("invalid_signature");

  if (payload.iss !== issuer) throw new Error("invalid_issuer");
  if (payload.client_id !== clientId) throw new Error("invalid_client");
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("invalid_subject");
  }
  if (typeof payload.sid !== "string" || !payload.sid) {
    throw new Error("invalid_session_id");
  }
  if (!Number.isFinite(payload.exp) || payload.exp <= now - clockToleranceSeconds) {
    throw new Error("token_expired");
  }
  if (payload.nbf !== undefined &&
      (!Number.isFinite(payload.nbf) || payload.nbf > now + clockToleranceSeconds)) {
    throw new Error("token_not_yet_valid");
  }
  if (payload.iat !== undefined &&
      (!Number.isFinite(payload.iat) || payload.iat > now + clockToleranceSeconds)) {
    throw new Error("invalid_issued_at");
  }

  if (expectedAudience !== undefined) {
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(expectedAudience)) throw new Error("invalid_audience");
  } else if (payload.aud !== undefined) {
    throw new Error("unexpected_audience");
  }

  // Role, organization and permission claims are intentionally not authorized here.
  // Resolve current internal memberships and resource ownership in Creator Network.
  return payload;
}
