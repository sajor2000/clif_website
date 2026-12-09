-- First-page preview image (JPEG bytes) for each document card.
--
-- Rendered in the uploading admin's browser (src/lib/doc-thumbnail.ts), since
-- serverless functions cannot convert Word or PDF files. NULL means no preview;
-- the card then shows a placeholder and admins get a "Generate preview" button.
--
-- Apply once:  node --env-file=.env scripts/apply-migration.mjs migrations/033-document-thumbnails.sql
ALTER TABLE documents ADD COLUMN thumb BLOB;
