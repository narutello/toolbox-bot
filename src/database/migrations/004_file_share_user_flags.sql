-- Snapshot of owner delivery preferences on each share
ALTER TABLE file_shares
  ADD COLUMN IF NOT EXISTS delete_after_send BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS message_delete_after_sec INTEGER NOT NULL DEFAULT 0;
