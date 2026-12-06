-- MB01-81 / MB01-85 / MB01-86 / MB01-88: schema khởi tạo cho Sprint 3
-- Hệ quản trị: PostgreSQL 16 (báo cáo chương 9 chọn pgvector trên PostgreSQL)
-- Bookings, BookingDetails, RoomLocks ở mức tối thiểu để API tìm phòng trống
-- tính đúng BR10; các cột còn lại (gói giá, add-ons, thanh toán) bổ sung ở MB01-98.

-- ===== Người dùng, vai trò, quyền (MB01-81, MB01-86) =====
CREATE TABLE roles (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(30) NOT NULL UNIQUE,        -- guest | receptionist | admin
  name        VARCHAR(100) NOT NULL,
  is_staff    BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE permissions (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(60) NOT NULL UNIQUE,         -- ví dụ users.manage
  name        VARCHAR(150) NOT NULL,
  module      VARCHAR(60) NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE role_permissions (
  role_id       INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(255) NOT NULL,
  phone          VARCHAR(20),
  password_hash  VARCHAR(100),                    -- bcrypt (BR02); NULL khi mới được mời
  role_id        INT NOT NULL REFERENCES roles(id),
  status         VARCHAR(20) NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'locked', 'invited')),
  invited_by     INT REFERENCES users(id),
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));   -- BR01

-- Token một lần cho lời mời nhân viên và đặt lại mật khẩu (BR04, BR05)
CREATE TABLE user_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(20) NOT NULL CHECK (type IN ('invite', 'reset_password')),
  token_hash  CHAR(64) NOT NULL UNIQUE,            -- SHA-256, không lưu token gốc
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_by  INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_tokens_user ON user_tokens (user_id, type);

-- ===== Hạng phòng, phòng vật lý, tiện nghi (MB01-81, MB01-85, MB01-88) =====
CREATE TABLE room_types (
  id                     SERIAL PRIMARY KEY,
  slug                   VARCHAR(80) NOT NULL UNIQUE,
  name_vi                VARCHAR(120) NOT NULL,
  name_en                VARCHAR(120) NOT NULL,
  short_description      VARCHAR(300),
  description            TEXT,
  area_m2                NUMERIC(6,1) NOT NULL,
  bed_type               VARCHAR(20) NOT NULL CHECK (bed_type IN ('king', 'queen', 'twin')),
  max_adults             SMALLINT NOT NULL CHECK (max_adults > 0),
  max_children           SMALLINT NOT NULL DEFAULT 0 CHECK (max_children >= 0),
  view_type              VARCHAR(20) NOT NULL
                         CHECK (view_type IN ('song', 'pho', 'noi-khu', 'san-thuong')),
  has_balcony            BOOLEAN NOT NULL DEFAULT FALSE,
  bathtub_type           VARCHAR(20) CHECK (bathtub_type IN ('trong-nha', 'lo-thien')),  -- NULL = không có bồn tắm
  base_price             INT NOT NULL CHECK (base_price > 0),   -- VNĐ/đêm, giá "từ" khi chưa có bảng giá mùa (MB01-99)
  weekend_surcharge_pct  NUMERIC(5,2) NOT NULL DEFAULT 0,       -- phụ thu đêm thứ Sáu, thứ Bảy (BR11)
  images                 JSONB NOT NULL DEFAULT '[]'::jsonb,
  popularity             INT NOT NULL DEFAULT 0,
  sort_order             INT NOT NULL DEFAULT 0,
  is_visible             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE amenities (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(40) NOT NULL UNIQUE,
  name_vi     VARCHAR(100) NOT NULL,
  name_en     VARCHAR(100) NOT NULL,
  icon        VARCHAR(40),
  sort_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE room_type_amenities (
  room_type_id INT NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
  amenity_id   INT NOT NULL REFERENCES amenities(id) ON DELETE CASCADE,
  PRIMARY KEY (room_type_id, amenity_id)
);

CREATE TABLE rooms (
  id            SERIAL PRIMARY KEY,
  room_type_id  INT NOT NULL REFERENCES room_types(id),
  room_number   VARCHAR(10) NOT NULL UNIQUE,
  floor         SMALLINT,
  status        VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive'))
);
CREATE INDEX rooms_type ON rooms (room_type_id) WHERE status = 'active';

-- ===== Tối thiểu cho kiểm tra phòng trống (BR10); MB01-98 mở rộng =====
CREATE TABLE bookings (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(20) NOT NULL UNIQUE,         -- ML-ddmm-nnnn (BR17)
  user_id     INT REFERENCES users(id),
  check_in    DATE NOT NULL,
  check_out   DATE NOT NULL,
  adults      SMALLINT NOT NULL DEFAULT 1,
  children    SMALLINT NOT NULL DEFAULT 0,
  status      VARCHAR(20) NOT NULL CHECK (status IN
              ('holding', 'pending_payment', 'confirmed', 'checked_in',
               'completed', 'cancelled', 'expired', 'no_show')),
  source      VARCHAR(20) NOT NULL DEFAULT 'website' CHECK (source IN ('website', 'chatbot', 'reception')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out > check_in)
);

CREATE TABLE booking_details (
  id            SERIAL PRIMARY KEY,
  booking_id    INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  room_type_id  INT NOT NULL REFERENCES room_types(id),
  room_id       INT REFERENCES rooms(id)
);
CREATE INDEX booking_details_room ON booking_details (room_id);

CREATE TABLE room_locks (
  id          SERIAL PRIMARY KEY,
  room_id     INT NOT NULL REFERENCES rooms(id),
  start_date  DATE NOT NULL,                       -- đêm đầu tiên bị khóa
  end_date    DATE NOT NULL,                       -- ngày trả (không tính đêm này)
  lock_type   VARCHAR(20) NOT NULL CHECK (lock_type IN ('hold', 'maintenance')),
  expires_at  TIMESTAMPTZ,                         -- bắt buộc với hold (10 phút, BR09)
  reason      VARCHAR(255),
  created_by  INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  CHECK (lock_type <> 'hold' OR expires_at IS NOT NULL)
);
CREATE INDEX room_locks_room_dates ON room_locks (room_id, start_date, end_date);
