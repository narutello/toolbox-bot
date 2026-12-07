-- Migration 002: Public file share links

CREATE TABLE IF NOT EXISTS file_shares (
  id BIGSERIAL PRIMARY KEY,
  token VARCHAR(32) NOT NULL UNIQUE,
  file_id TEXT NOT NULL,
  file_unique_id TEXT,
  file_type VARCHAR(32) NOT NULL,
  file_name VARCHAR(512),
  mime_type VARCHAR(128),
  file_size BIGINT,
  owner_telegram_id BIGINT NOT NULL,
  download_count INTEGER NOT NULL DEFAULT 0,
  max_downloads INTEGER,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_file_shares_token ON file_shares(token);
CREATE INDEX IF NOT EXISTS idx_file_shares_owner ON file_shares(owner_telegram_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_file_shares_expires ON file_shares(expires_at) WHERE is_active = TRUE;
