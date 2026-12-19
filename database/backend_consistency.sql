-- PostgreSQL. Apply before deploying the backend. Safe to run again.
-- If duplicate school records exist, the unique index creation stops the
-- transaction. Review those records manually; this script deletes no data.
BEGIN;

CREATE TABLE IF NOT EXISTS revoked_access_tokens (
    jti VARCHAR(128) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_revoked_access_tokens_expiry
    ON revoked_access_tokens (expires_at);

ALTER TABLE student_personal
    ADD COLUMN IF NOT EXISTS aadhaar_no TEXT,
    ADD COLUMN IF NOT EXISTS pan_no TEXT;
ALTER TABLE student_personal
    ALTER COLUMN aadhaar_no TYPE TEXT,
    ALTER COLUMN pan_no TYPE TEXT;

-- Replace obsolete global uniqueness, regardless of the original index name.
DO $migration$
DECLARE
    old_rule RECORD;
BEGIN
    FOR old_rule IN
        SELECT i.indexrelid::regclass AS index_name, c.conname
        FROM pg_index i
        LEFT JOIN pg_constraint c
            ON c.conindid = i.indexrelid AND c.contype = 'u'
        WHERE i.indrelid = 'student_qualifications'::regclass
          AND i.indisunique AND NOT i.indisprimary
          AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnatts = 2
          AND (SELECT count(*) FROM pg_attribute a
               WHERE a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
                 AND a.attname IN ('reg_no', 'qualification_type')) = 2
    LOOP
        IF old_rule.conname IS NOT NULL THEN
            EXECUTE format('ALTER TABLE student_qualifications DROP CONSTRAINT %I', old_rule.conname);
        ELSE
            EXECUTE format('DROP INDEX %s', old_rule.index_name);
        END IF;
    END LOOP;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_qualifications_unique_school
    ON student_qualifications (reg_no, qualification_type)
    WHERE qualification_type IN ('CLASS_10', 'CLASS_12');

COMMIT;
