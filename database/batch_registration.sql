-- Apply before deploying this backend. Does not close existing student accounts.
BEGIN;

CREATE TABLE IF NOT EXISTS registration_batches (
    batch_year SMALLINT PRIMARY KEY CHECK (batch_year BETWEEN 2023 AND 2099),
    enabled BOOLEAN NOT NULL DEFAULT FALSE
);

-- Retain the previously supported 2024 batch. All other years require TPO action.
INSERT INTO registration_batches (batch_year, enabled)
SELECT y, y = 2024
FROM generate_series(2023, GREATEST(2024, EXTRACT(YEAR FROM CURRENT_DATE)::integer)) AS y
ON CONFLICT (batch_year) DO NOTHING;

ALTER TABLE programs ADD COLUMN IF NOT EXISTS max_semesters SMALLINT
    NOT NULL DEFAULT 8 CHECK (max_semesters BETWEEN 1 AND 20);

ALTER TABLE student_academics
    ADD COLUMN IF NOT EXISTS calculated_cgpa NUMERIC(4,2) CHECK (calculated_cgpa BETWEEN 0 AND 10),
    ADD COLUMN IF NOT EXISTS official_cgpa NUMERIC(4,2) CHECK (official_cgpa BETWEEN 0 AND 10);

-- Preserve verified records and calculate provisional grades independently.
WITH grades AS (
    SELECT a.reg_no,
           CASE WHEN COUNT(r.credits) = COUNT(*) THEN
               ROUND(SUM(s.sgpa * r.credits) / NULLIF(SUM(r.credits), 0), 2)
           END AS weighted
    FROM student_academics a
    JOIN student_semester_results s ON s.reg_no = a.reg_no
    LEFT JOIN semester_settings r ON r.batch_year = a.admission_year
        AND r.program_id = a.program_id AND r.semester = s.semester
    WHERE s.sgpa IS NOT NULL
    GROUP BY a.reg_no
)
UPDATE student_academics a
SET calculated_cgpa = g.weighted,
    official_cgpa = CASE WHEN a.profile_verified = 1 OR a.cgpa IS DISTINCT FROM g.weighted
                         THEN a.cgpa END
FROM grades g
WHERE a.reg_no = g.reg_no AND a.calculated_cgpa IS NULL AND a.official_cgpa IS NULL;

UPDATE student_academics
SET official_cgpa = cgpa
WHERE calculated_cgpa IS NULL AND official_cgpa IS NULL AND cgpa IS NOT NULL;

COMMIT;
