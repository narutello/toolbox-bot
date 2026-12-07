-- Migration 003: caption + source metadata for forwarded channel posts

ALTER TABLE file_shares
  ADD COLUMN IF NOT EXISTS caption TEXT,
  ADD COLUMN IF NOT EXISTS source_meta JSONB;
