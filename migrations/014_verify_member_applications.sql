ALTER TABLE users
    ADD COLUMN IF NOT EXISTS requested_role VARCHAR(20),
    ADD COLUMN IF NOT EXISTS application_student_number VARCHAR(50);

UPDATE users
SET requested_role = role,
    role = 'applicant',
    alumni_verification = CASE WHEN alumni_verification = 'rejected' THEN 'rejected' ELSE 'pending' END
WHERE role IN ('student', 'alumni')
  AND alumni_verification IS DISTINCT FROM 'approved';
