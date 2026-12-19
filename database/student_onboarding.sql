-- Run before deploying the nullable lateral-entry field.
-- Existing false values may be genuine answers. Preserve all saved records.
BEGIN;

ALTER TABLE students ALTER COLUMN name DROP NOT NULL;
ALTER TABLE student_academics
    ALTER COLUMN program_id DROP NOT NULL,
    ALTER COLUMN lateral_entry DROP NOT NULL,
    ALTER COLUMN lateral_entry DROP DEFAULT;

COMMIT;
