-- Shared documents for CLIF grant proposals (e.g. the NIH foreign-component
-- justification), stored as files in the database rather than the public repo
-- because they can carry named contacts and site details.
--
-- Any approved member can list and download; only admins upload or delete.
-- See src/pages/portal/grant-resources.astro and src/pages/api/grant-resources/.
--
-- Apply once:  node --env-file=.env scripts/apply-migration.mjs migrations/031-grant-resources.sql
CREATE TABLE IF NOT EXISTS grant_resources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
