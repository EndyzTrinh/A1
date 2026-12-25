-- MB01-43: Danh sách hạng phòng yêu thích của khách (FR09.04, YC09).
-- Định nghĩa lấy từ database-api/schema_full.sql (thiết kế CSDL v1.1).
CREATE TABLE favorites (
  user_id        INT          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_type_id   INT          NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_type_id)
);
CREATE INDEX favorites_user ON favorites (user_id, created_at DESC);
