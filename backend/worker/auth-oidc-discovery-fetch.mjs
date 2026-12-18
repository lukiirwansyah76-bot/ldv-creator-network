import { validateOidcMetadata } from "./auth-oidc-metadata.mjs";

const MAX_METADATA_BYTES = 32 * 1024;

function validateDiscoveryConfig({
  discoveryUrl, allowedDiscoveryHosts, expectedIssuer, allowedJwksHosts,
  fetcher = globalThis.fetch, timeoutMs = 5000
} = {}) {
  if (typeof discoveryUrl !== "string" || !Array.isArray(allowedDiscoveryHosts) ||
      allowedDiscoveryHosts.length === 0 || !expectedIssuer ||
      !Array.isArray(allowedJwksHosts) || allowedJwksHosts.length === 0 ||
      typeof fetcher !== "function" || !Number.isInteger(timeoutMs) ||
      timeoutMs < 500 || timeoutMs > 10000) {
    throw new TypeError("Invalid pinned OIDC discovery configuration");
  }
  let url;
  try { url = new URL(discoveryUrl); } catch { throw new TypeError("Invalid OIDC discovery URL"); }
  if (url.protocol !== "https:" || url.username || url.password ||
      url.search || url.hash || !allowedDiscoveryHosts.includes(url.hostname)) {
    throw new TypeError("OIDC discovery URL must be HTTPS on an explicitly allowed host");
  }
  return {
    url: url.toString(), expectedIssuer, allowedJwksHosts,
    fetcher, timeoutMs
  };
}

/**
 * Fetch a pinned OIDC discovery document. The endpoint is fixed by trusted
 * application configuration; redirects and caller-controlled URLs are rejected.
 */
export async function fetchAndValidateOidcMetadata(config) {
  const trusted = validateDiscoveryConfig(config);
  const response = await trusted.fetcher(trusted.url, {
    method: "GET",
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(trusted.timeoutMs)
  });
  if (!response || response.status !== 200 || response.redirected) {
    throw new Error("oidc_discovery_http_error");
  }
  const contentType = response.headers?.get?.("content-type") || "";
  const mediaType = contentType.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json" && mediaType !== "application/jwk-set+json") {
    throw new Error("oidc_discovery_content_type_error");
  }
  const length = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(length) && length > MAX_METADATA_BYTES) {
    throw new Error("oidc_discovery_response_too_large");
  }
  const body = await response.text();
  if (new TextEncoder().encode(body).byteLength > MAX_METADATA_BYTES) {
    throw new Error("oidc_discovery_response_too_large");
  }
  let metadata;
  try { metadata = JSON.parse(body); } catch {
    throw new Error("oidc_discovery_invalid_json");
  }
  const validated = validateOidcMetadata(metadata, {
    expectedIssuer: trusted.expectedIssuer,
    allowedJwksHosts: trusted.allowedJwksHosts
  });
  return Object.freeze({
    ...validated,
    metadata: Object.freeze({
      issuer: metadata.issuer,
      jwks_uri: metadata.jwks_uri,
      authorization_endpoint: metadata.authorization_endpoint,
      token_endpoint: metadata.token_endpoint,
      userinfo_endpoint: metadata.userinfo_endpoint,
      end_session_endpoint: metadata.end_session_endpoint,
      response_types_supported: metadata.response_types_supported,
      subject_types_supported: metadata.subject_types_supported,
      id_token_signing_alg_values_supported: metadata.id_token_signing_alg_values_supported,
      code_challenge_methods_supported: metadata.code_challenge_methods_supported
    })
  });
}
