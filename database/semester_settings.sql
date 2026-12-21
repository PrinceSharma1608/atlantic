BEGIN;
CREATE TABLE IF NOT EXISTS semester_settings (
    batch_year SMALLINT NOT NULL CHECK (batch_year BETWEEN 1900 AND 2100),
    program_id INTEGER NOT NULL REFERENCES programs(program_id),
    semester SMALLINT NOT NULL CHECK (semester > 0),
    credits NUMERIC(6,2) NOT NULL CHECK (credits BETWEEN 0.01 AND 9999.99),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (batch_year, program_id, semester)
);

-- Preserve old weighting only where grades already exist. Only TPO can open entry.
INSERT INTO semester_settings (batch_year, program_id, semester, credits, enabled)
SELECT DISTINCT a.admission_year, a.program_id, s.semester, w.credits, FALSE
FROM student_academics a
JOIN student_semester_results s ON s.reg_no = a.reg_no
JOIN (VALUES (1,20), (2,20), (3,25), (4,24), (5,24)) w(semester, credits)
    ON w.semester = s.semester
WHERE s.sgpa IS NOT NULL AND a.admission_year BETWEEN 1900 AND 2100
    AND a.program_id IS NOT NULL
ON CONFLICT DO NOTHING;
COMMIT;
