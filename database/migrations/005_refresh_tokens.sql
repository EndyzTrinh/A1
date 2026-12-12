-- MB01-83: Refresh Token cho đăng nhập JWT.
-- Mỗi lần đăng nhập tạo một "family"; mỗi lần refresh thì token cũ bị thu hồi và cấp token mới cùng family.
-- Nếu token đã thu hồi bị dùng lại (nghi bị đánh cắp) thì thu hồi cả family.
-- Chỉ lưu SHA-256 của token, không lưu token gốc.
CREATE TABLE refresh_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id   UUID NOT NULL,
  token_hash  CHAR(64) NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by INT REFERENCES refresh_tokens(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family ON refresh_tokens (family_id);
