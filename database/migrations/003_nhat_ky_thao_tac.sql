-- MB01-87: Nhật ký thao tác quản trị (PF04.3). Giữ nguyên định nghĩa audit_logs trong database-api/schema_full.sql.
CREATE TABLE audit_logs (
  id                       BIGSERIAL      PRIMARY KEY,
  actor_id                 INT            REFERENCES users(id),
  action                   VARCHAR(60)    NOT NULL,  -- vd users.change_role
  entity                   VARCHAR(40)    NOT NULL,
  entity_id                VARCHAR(40),
  before                   JSONB,
  after                    JSONB,
  ip                       INET,
  request_id               VARCHAR(40),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX audit_entity ON audit_logs (entity, entity_id);
CREATE INDEX audit_created ON audit_logs (created_at DESC);

-- Quyền xem nhật ký: chỉ Quản trị viên
INSERT INTO permissions (code, name, module, sort_order)
VALUES ('audit.view', 'Xem nhật ký thao tác (A10)', 'Quản trị', 150)
ON CONFLICT (code) DO NOTHING;

-- CSDL đã có dữ liệu mẫu: cấp quyền cho vai trò admin (CSDL mới thì seed tự cấp)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code = 'audit.view'
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;
