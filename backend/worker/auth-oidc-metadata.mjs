/**
 * Validate OIDC discovery metadata against pinned application configuration.
 * This function performs no network request and never trusts token-supplied URLs.
 */
export function validateOidcMetadata(metadata, {
  expectedIssuer,
  allowedJwksHosts
} = {}) {
  if (!expectedIssuer || !Array.isArray(allowedJwksHosts) || allowedJwksHosts.length === 0) {
    throw new Error("invalid_oidc_metadata_configuration");
  }
  if (!metadata || typeof metadata !== "object" ||
      typeof metadata.issuer !== "string" ||
      metadata.issuer !== expectedIssuer ||
      typeof metadata.jwks_uri !== "string") {
    throw new Error("oidc_issuer_or_jwks_uri_mismatch");
  }
  let url;
  try { url = new URL(metadata.jwks_uri); } catch {
    throw new Error("invalid_oidc_jwks_uri");
  }
  if (url.protocol !== "https:" || url.username || url.password ||
      url.search || url.hash || !allowedJwksHosts.includes(url.hostname)) {
    throw new Error("untrusted_oidc_jwks_uri");
  }
  return Object.freeze({
    issuer: expectedIssuer,
    jwksUrl: url.toString(),
    jwksHost: url.hostname
  });
}
