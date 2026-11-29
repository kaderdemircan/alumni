CREATE TABLE IF NOT EXISTS work_experiences (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company_name VARCHAR(200) NOT NULL,
    position_title VARCHAR(150) NOT NULL,
    industry VARCHAR(100),
    location VARCHAR(100),
    start_date DATE NOT NULL,
    end_date DATE,
    is_current BOOLEAN DEFAULT FALSE,
    description TEXT
);
CREATE INDEX IF NOT EXISTS idx_career_work_user ON work_experiences (user_id, start_date DESC);

ALTER TABLE users ADD COLUMN IF NOT EXISTS networking_preferences JSONB NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS member_requests (
    id BIGSERIAL PRIMARY KEY,
    sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(12) NOT NULL CHECK (kind IN ('connection', 'mentorship')),
    status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    message VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (sender_id <> recipient_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_member_connection_active
    ON member_requests ((LEAST(sender_id, recipient_id)), (GREATEST(sender_id, recipient_id)))
    WHERE kind = 'connection' AND status <> 'declined';
CREATE UNIQUE INDEX IF NOT EXISTS idx_member_mentorship_active
    ON member_requests (sender_id, recipient_id)
    WHERE kind = 'mentorship' AND status <> 'declined';
CREATE INDEX IF NOT EXISTS idx_member_requests_recipient ON member_requests (recipient_id);
