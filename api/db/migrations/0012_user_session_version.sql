-- Invalidate stale JWTs after password resets, password changes, or user
-- status changes. Existing rows start at version 0; new tokens carry the
-- current value and are rejected once it changes.

ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
