ALTER TABLE users
    ADD COLUMN IF NOT EXISTS country VARCHAR(100),
    ADD COLUMN IF NOT EXISTS graduation_year SMALLINT,
    ADD COLUMN IF NOT EXISTS faculty VARCHAR(150),
    ADD COLUMN IF NOT EXISTS department VARCHAR(150),
    ADD COLUMN IF NOT EXISTS employment_status VARCHAR(20)
        CHECK (employment_status IN ('employed', 'seeking', 'unemployed'));
