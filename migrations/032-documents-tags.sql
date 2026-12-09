-- Grant Resources becomes the general Documents library, with free-form tags.
--
-- Renames grant_resources to documents and adds a tags column: a JSON array of
-- lowercase strings (see src/lib/document-tags.ts). Filtering happens in the
-- page, so tags are not a separate table.
--
-- Apply once:  node --env-file=.env scripts/apply-migration.mjs migrations/032-documents-tags.sql
ALTER TABLE grant_resources RENAME TO documents;
ALTER TABLE documents ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
