-- Apply once before deploying the staff signup API. Existing staff keep their roles.
BEGIN;
ALTER TABLE tpo
    ALTER COLUMN role DROP NOT NULL,
    ALTER COLUMN role DROP DEFAULT,
    ADD COLUMN password_change_required BOOLEAN NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT tpo_pending_password CHECK (NOT password_change_required OR role IS NULL);

-- Older installations created by alt 2.sql used uppercase ADMIN and HOD.
ALTER TABLE tpo DROP CONSTRAINT IF EXISTS tpo_role_check;
UPDATE tpo SET role = 'HoD' WHERE role = 'HOD';
UPDATE tpo SET role = 'Admin' WHERE role = 'ADMIN';
ALTER TABLE tpo ADD CONSTRAINT tpo_role_check CHECK (role IN ('TPO', 'HoD', 'Admin'));
COMMIT;
