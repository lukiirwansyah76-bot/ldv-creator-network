-- LDV Creator Network — OAuth transaction storage (staging migration draft).
-- Apply only after review and explicit migration approval.
-- The PKCE verifier and nonce are encrypted in the payload by the Worker.
-- Raw OAuth state is never stored; state_hash is SHA-256(state).

CREATE TABLE IF NOT EXISTS oauth_transactions (
  state_hash TEXT PRIMARY KEY NOT NULL
    CHECK (length(state_hash) = 64),
  key_id TEXT NOT NULL CHECK (length(key_id) BETWEEN 1 AND 32),
  iv TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  CHECK (created_at >= 0),
  CHECK (expires_at > created_at)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_oauth_transactions_expiry
  ON oauth_transactions (expires_at);
