const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64url(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    out += BASE64URL[a >> 2];
    out += BASE64URL[((a & 3) << 4) | (b >> 4)];
    if (hasB) out += BASE64URL[((b & 15) << 2) | (c >> 6)];
    if (hasC) out += BASE64URL[c & 63];
  }
  return out;
}

function secureEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function validateHttpsUrl(value, label, allowedHosts) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError("invalid_" + label); }
  if (url.protocol !== "https:" || url.username || url.password || url.hash ||
      !allowedHosts.includes(url.hostname)) {
    throw new TypeError("untrusted_" + label);
  }
  return url;
}

function validateVerifier(verifier) {
  if (typeof verifier !== "string" || verifier.length < 43 || verifier.length > 128 ||
      !/^[A-Za-z0-9._~-]+$/.test(verifier)) {
    throw new TypeError("invalid_pkce_code_verifier");
  }
}

export async function createOAuthTransaction({ cryptoImpl = globalThis.crypto } = {}) {
  if (!cryptoImpl?.getRandomValues || !cryptoImpl?.subtle) {
    throw new TypeError("web_crypto_required");
  }
  const random = () => {
    const bytes = new Uint8Array(32);
    cryptoImpl.getRandomValues(bytes);
    return base64url(bytes);
  };
  const state = random();
  const nonce = random();
  const codeVerifier = random();
  const digest = await cryptoImpl.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = base64url(new Uint8Array(digest));
  return Object.freeze({ state, nonce, codeVerifier, codeChallenge, codeChallengeMethod: "S256" });
}

export async function buildAuthorizationRequest({
  authorizationEndpoint, allowedAuthorizationHosts, clientId, redirectUri,
  allowedRedirectHosts, state, nonce, codeVerifier, scope = "openid profile email",
  cryptoImpl = globalThis.crypto
} = {}) {
  if (typeof clientId !== "string" || !clientId.trim() ||
      typeof state !== "string" || state.length < 32 || state.length > 256 ||
      typeof nonce !== "string" || nonce.length < 32 || nonce.length > 256 ||
      typeof scope !== "string" || scope.length > 256 || !scope.split(/\s+/).includes("openid")) {
    throw new TypeError("invalid_oauth_authorization_configuration");
  }
  validateVerifier(codeVerifier);
  const endpoint = validateHttpsUrl(authorizationEndpoint, "authorization_endpoint", allowedAuthorizationHosts);
  const callback = validateHttpsUrl(redirectUri, "redirect_uri", allowedRedirectHosts);
  if (endpoint.search || endpoint.hash) throw new TypeError("invalid_authorization_endpoint");
  if (callback.search || callback.hash) throw new TypeError("invalid_redirect_uri");
  if (!cryptoImpl?.subtle) throw new TypeError("web_crypto_required");
  const digest = await cryptoImpl.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const challenge = base64url(new Uint8Array(digest));
  endpoint.searchParams.set("client_id", clientId);
  endpoint.searchParams.set("redirect_uri", callback.toString());
  endpoint.searchParams.set("response_type", "code");
  endpoint.searchParams.set("scope", scope.trim().replace(/\s+/g, " "));
  endpoint.searchParams.set("state", state);
  endpoint.searchParams.set("nonce", nonce);
  endpoint.searchParams.set("code_challenge", challenge);
  endpoint.searchParams.set("code_challenge_method", "S256");
  return Object.freeze({ url: endpoint.toString(), codeChallenge: challenge });
}

export function validateOAuthCallback(callbackUrl, {
  expectedCallbackUrl, expectedState
} = {}) {
  if (typeof expectedState !== "string" || expectedState.length < 32 ||
      typeof expectedCallbackUrl !== "string") {
    throw new TypeError("invalid_oauth_callback_configuration");
  }
  let actual;
  let expected;
  try {
    actual = new URL(callbackUrl);
    expected = new URL(expectedCallbackUrl);
  } catch {
    throw new Error("invalid_oauth_callback_url");
  }
  if (actual.origin !== expected.origin || actual.pathname !== expected.pathname ||
      actual.username || actual.password || actual.hash ||
      expected.search || expected.hash) {
    throw new Error("oauth_callback_uri_mismatch");
  }
  const allowed = new Set(["code", "state", "error", "error_description"]);
  for (const key of actual.searchParams.keys()) {
    if (!allowed.has(key) || actual.searchParams.getAll(key).length !== 1) {
      throw new Error("oauth_callback_unexpected_parameter");
    }
  }
  const state = actual.searchParams.get("state");
  if (!secureEqual(state, expectedState)) throw new Error("oauth_callback_state_mismatch");

  const code = actual.searchParams.get("code");
  const providerError = actual.searchParams.get("error");
  if ((code && providerError) || (!code && !providerError)) {
    throw new Error("oauth_callback_missing_or_conflicting_result");
  }
  if (providerError) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(providerError)) {
      throw new Error("oauth_callback_provider_error");
    }
    return Object.freeze({ ok: false, error: providerError });
  }
  if (code.length > 4096 || /[\s\u0000-\u001f]/.test(code)) {
    throw new Error("oauth_callback_invalid_code");
  }
  return Object.freeze({ ok: true, code, state });
}
