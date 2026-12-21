-- Run before deploying one-time academic answers, even if the earlier
-- lateral-entry update was applied. Preserve all recorded zeros and false.
BEGIN;

ALTER TABLE students ALTER COLUMN name DROP NOT NULL;
ALTER TABLE student_academics
    ALTER COLUMN program_id DROP NOT NULL,
    ALTER COLUMN education_gap_years DROP NOT NULL,
    ALTER COLUMN education_gap_years DROP DEFAULT,
    ALTER COLUMN active_backlogs DROP NOT NULL,
    ALTER COLUMN active_backlogs DROP DEFAULT,
    ALTER COLUMN total_backlogs DROP NOT NULL,
    ALTER COLUMN total_backlogs DROP DEFAULT,
    ALTER COLUMN lateral_entry DROP NOT NULL,
    ALTER COLUMN lateral_entry DROP DEFAULT;

COMMIT;
