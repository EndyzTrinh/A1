-- Lược đồ CSDL đầy đủ – Website đặt phòng boutique (Nhóm 8 SCD) – sinh từ tài liệu thiết kế v1.1 (07/12/2026, cập nhật theo Figma)
-- PostgreSQL 16. Bảng "Đã có" nằm trong 001_khoi_tao_schema.sql; khi tách migration chỉ lấy phần mới/ALTER.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_uuid()

-- roles: Vai trò (BR05). [Đã có]
CREATE TABLE roles (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(30)    NOT NULL UNIQUE,  -- guest | receptionist | admin
  name                     VARCHAR(100)   NOT NULL,  -- Khách, Lễ tân, Quản trị viên
  is_staff                 BOOLEAN        NOT NULL DEFAULT FALSE  -- Nhân viên được vào /admin
);

-- permissions: Quyền chức năng, hiển thị ở ma trận A10. [Đã có]
CREATE TABLE permissions (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(60)    NOT NULL UNIQUE,  -- vd bookings.manage
  name                     VARCHAR(150)   NOT NULL,
  module                   VARCHAR(60)    NOT NULL,  -- Nhóm hiển thị
  sort_order               INT            NOT NULL DEFAULT 0
);

-- role_permissions: Gán quyền cho vai trò. [Đã có]
CREATE TABLE role_permissions (
  role_id                  INT            NOT NULL REFERENCES roles(id) ON DELETE CASCADE,  -- PK
  permission_id            INT            NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,  -- PK
  PRIMARY KEY (role_id, permission_id)
);

-- users: Người dùng mọi vai trò (P14, P15, A10). [Đã có + bổ sung cột]
CREATE TABLE users (
  id                       SERIAL         PRIMARY KEY,
  full_name                VARCHAR(120)   NOT NULL,
  email                    VARCHAR(255)   NOT NULL,  -- Duy nhất, không đổi (BR01)
  phone                    VARCHAR(20),
  password_hash            VARCHAR(100),  -- bcrypt (BR02); NULL khi mới mời hoặc đăng nhập Google
  role_id                  INT            NOT NULL REFERENCES roles(id),
  status                   VARCHAR(20)    NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','invited')),
  avatar_url               VARCHAR(500),  -- (bổ sung) FR01.05
  nationality              CHAR(2),  -- (bổ sung) mã ISO quốc gia
  date_of_birth            DATE,  -- (bổ sung) FR01.05
  google_sub               VARCHAR(64)    UNIQUE,  -- (bổ sung) FR01.03
  invited_by               INT            REFERENCES users(id),
  last_login_at            TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

-- user_tokens: Token một lần: lời mời nhân viên, đặt lại mật khẩu (BR04). [Đã có]
CREATE TABLE user_tokens (
  id                       SERIAL         PRIMARY KEY,
  user_id                  INT            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                     VARCHAR(20)    NOT NULL CHECK (type IN ('invite','reset_password')),
  token_hash               CHAR(64)       NOT NULL UNIQUE,  -- SHA-256
  expires_at               TIMESTAMPTZ    NOT NULL,  -- 30 phút / 72 giờ
  used_at                  TIMESTAMPTZ,
  created_by               INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- refresh_tokens: Phiên đăng nhập, refresh token xoay vòng (FR01.02). [Mới]
CREATE TABLE refresh_tokens (
  id                       BIGSERIAL      PRIMARY KEY,
  user_id                  INT            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash               CHAR(64)       NOT NULL UNIQUE,
  family_id                UUID           NOT NULL,  -- Thu hồi cả họ khi token bị dùng lại
  remember_me              BOOLEAN        NOT NULL DEFAULT FALSE,  -- “Ghi nhớ”: 30 ngày, không thì 7 ngày
  expires_at               TIMESTAMPTZ    NOT NULL,
  revoked_at               TIMESTAMPTZ,
  user_agent               VARCHAR(255),
  ip                       INET,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id);

-- room_types: Hạng phòng (P03, P04, A06). [Đã có + bổ sung cột]
CREATE TABLE room_types (
  id                       SERIAL         PRIMARY KEY,
  slug                     VARCHAR(80)    NOT NULL UNIQUE,  -- URL /phong/{slug}
  name_vi                  VARCHAR(120)   NOT NULL,
  name_en                  VARCHAR(120)   NOT NULL,
  short_description        VARCHAR(300),  -- Thẻ phòng
  description              TEXT,  -- Mô tả kể chuyện
  area_m2                  NUMERIC(6,1)   NOT NULL,
  bed_type                 VARCHAR(20)    NOT NULL CHECK (bed_type IN ('king','queen','twin')),
  max_adults               SMALLINT       NOT NULL CHECK (max_adults > 0),  -- BR07
  max_children             SMALLINT       NOT NULL DEFAULT 0,
  view_type                VARCHAR(20)    NOT NULL CHECK (view_type IN ('song','pho','noi-khu','san-thuong')),  -- Bộ lọc FR02.04
  has_balcony              BOOLEAN        NOT NULL DEFAULT FALSE,
  bathtub_type             VARCHAR(20)    CHECK (bathtub_type IN ('trong-nha','lo-thien')),  -- NULL = không có
  base_price               INT            NOT NULL CHECK (base_price > 0),  -- Giá mặc định khi không có giá mùa
  weekend_surcharge_pct    NUMERIC(5,2)   NOT NULL DEFAULT 15,  -- BR11; Figma A07: +15% đêm Thứ 6, Thứ 7
  images                   JSONB          NOT NULL DEFAULT '[]',  -- [{url, alt, isCover, order}]
  badge                    VARCHAR(40),  -- (bổ sung) nhãn thẻ: “Có ban công”
  policies                 JSONB,  -- (bổ sung) chính sách riêng: giường phụ, thú cưng
  popularity               INT            NOT NULL DEFAULT 0,  -- Sắp xếp “Phổ biến”
  sort_order               INT            NOT NULL DEFAULT 0,
  is_visible               BOOLEAN        NOT NULL DEFAULT TRUE,  -- Ẩn thay vì xóa
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);

-- favorites: Hạng phòng yêu thích (FR09.04). [Mới]
CREATE TABLE favorites (
  user_id                  INT            NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- PK
  room_type_id             INT            NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,  -- PK
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_type_id)
);

-- amenities: Tiện nghi phòng (12 mục, P04). [Đã có]
CREATE TABLE amenities (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(40)    NOT NULL UNIQUE,
  name_vi                  VARCHAR(100)   NOT NULL,
  name_en                  VARCHAR(100)   NOT NULL,
  icon                     VARCHAR(40),  -- Tên icon Phosphor
  sort_order               INT            NOT NULL DEFAULT 0
);

-- room_type_amenities: Tiện nghi của từng hạng. [Đã có]
CREATE TABLE room_type_amenities (
  room_type_id             INT            NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,  -- PK
  amenity_id               INT            NOT NULL REFERENCES amenities(id) ON DELETE CASCADE,  -- PK
  PRIMARY KEY (room_type_id, amenity_id)
);

-- rooms: Phòng vật lý (A04, A06). [Đã có + bổ sung cột]
CREATE TABLE rooms (
  id                       SERIAL         PRIMARY KEY,
  room_type_id             INT            NOT NULL REFERENCES room_types(id),
  room_number              VARCHAR(10)    NOT NULL UNIQUE,  -- vd 305
  floor                    SMALLINT,
  status                   VARCHAR(20)    NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),  -- inactive = ngừng kinh doanh; “Sẵn sàng / Đang có khách / Bảo trì” trên A06 tính từ đơn và room_locks
  note                     VARCHAR(255)  -- (bổ sung theo Figma A06 tab Phòng) ghi chú, vd “Điều hòa”
);
CREATE INDEX rooms_type ON rooms (room_type_id) WHERE status = 'active';

-- seasons: Mùa giá (FR06.02). [Mới]
CREATE TABLE seasons (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(20)    NOT NULL UNIQUE,  -- low | high | holiday
  name_vi                  VARCHAR(60)    NOT NULL,  -- Thấp điểm, Cao điểm, Lễ Tết
  adjust_pct               NUMERIC(5,2)   NOT NULL DEFAULT 0,  -- (bổ sung theo Figma A07) % cộng vào giá cơ bản: 0 / +20 / +40
  color                    CHAR(7)  -- Màu trên lưới A07
);

-- season_periods: (Bổ sung theo Figma A07) Khoảng ngày thuộc mỗi mùa; lưới A07 hiển thị theo tháng T1–T12. [Mới]
CREATE TABLE season_periods (
  id                       SERIAL         PRIMARY KEY,
  season_id                INT            NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  start_date               DATE           NOT NULL,
  end_date                 DATE           NOT NULL,  -- Ngày cuối (tính cả ngày này)
  note                     VARCHAR(100),  -- vd Tết Nguyên đán 2027
  updated_by               INT            REFERENCES users(id),
  CHECK (end_date >= start_date),
  EXCLUDE USING gist (daterange(start_date, end_date, '[]') WITH &&)
);

-- seasonal_rates: Giá ghi đè theo hạng × ngày (tùy chọn). Mặc định giá đêm = base_price × (1 + seasons.adjust_pct) × (1 + phụ thu cuối tuần) (BR11). [Mới]
CREATE TABLE seasonal_rates (
  room_type_id             INT            NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,  -- PK
  stay_date                DATE           NOT NULL,  -- PK – đêm áp dụng
  season_id                INT            REFERENCES seasons(id),  -- NULL = giá đặc biệt không theo mùa
  price                    INT            NOT NULL CHECK (price > 0),  -- VNĐ/đêm trước phụ thu cuối tuần
  updated_by               INT            REFERENCES users(id),
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),
  PRIMARY KEY (room_type_id, stay_date)
);

-- rate_plans: Gói giá (BR12, FR06.03). [Mới]
CREATE TABLE rate_plans (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(30)    NOT NULL UNIQUE,  -- flexible | breakfast | non_refundable
  name_vi                  VARCHAR(100)   NOT NULL,
  name_en                  VARCHAR(100)   NOT NULL,
  description              TEXT,  -- Quyền lợi hiển thị trên thẻ
  adjust_type              VARCHAR(10)    NOT NULL CHECK (adjust_type IN ('percent','amount')),
  adjust_value             NUMERIC(12,2)  NOT NULL DEFAULT 0,  -- -15 (%) hoặc +360000 (đ/đêm, Figma A07)
  refundable               BOOLEAN        NOT NULL DEFAULT TRUE,
  free_cancel_hours        SMALLINT,  -- 48 (BR18)
  includes_breakfast       BOOLEAN        NOT NULL DEFAULT FALSE,
  allow_pay_at_hotel       BOOLEAN        NOT NULL DEFAULT FALSE,  -- BR15
  is_active                BOOLEAN        NOT NULL DEFAULT TRUE,
  sort_order               INT            NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);

-- rate_plan_room_types: Gói áp dụng cho hạng phòng nào. [Mới]
CREATE TABLE rate_plan_room_types (
  rate_plan_id             INT            NOT NULL REFERENCES rate_plans(id) ON DELETE CASCADE,  -- PK
  room_type_id             INT            NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,  -- PK
  PRIMARY KEY (rate_plan_id, room_type_id)
);

-- addons: Dịch vụ thêm (FR04.02, FR06.04). [Mới]
CREATE TABLE addons (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(40)    NOT NULL UNIQUE,  -- airport_pickup, extra_breakfast, spa_60, decoration, early_checkin
  name_vi                  VARCHAR(100)   NOT NULL,
  name_en                  VARCHAR(100)   NOT NULL,
  description              VARCHAR(300),
  image_url                VARCHAR(500),
  price                    INT            NOT NULL CHECK (price >= 0),
  unit                     VARCHAR(20)    NOT NULL CHECK (unit IN ('per_booking','per_person_night','per_unit')),  -- lượt / người / ngày
  max_quantity             SMALLINT,  -- Figma: 2 / đơn, 4 / phòng, 4 / đơn, 1 / đơn
  limit_scope              VARCHAR(12)    NOT NULL DEFAULT 'per_booking' CHECK (limit_scope IN ('per_booking','per_room')),  -- (bổ sung theo Figma A07) giới hạn tính theo đơn hay theo phòng
  price_on_request         BOOLEAN        NOT NULL DEFAULT FALSE,  -- (bổ sung theo Figma A07) “Theo tình trạng” – Nhận phòng sớm
  requires_confirmation    BOOLEAN        NOT NULL DEFAULT FALSE,  -- Nhận phòng sớm
  is_active                BOOLEAN        NOT NULL DEFAULT TRUE,
  sort_order               INT            NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);

-- gallery_images: (Bổ sung theo Figma P01 mục 05, P07) Ảnh thư viện có nhóm lọc. [Mới]
CREATE TABLE gallery_images (
  id                       SERIAL         PRIMARY KEY,
  category                 VARCHAR(20)    NOT NULL CHECK (category IN ('room','dining','space','event')),  -- Tab lọc
  url                      VARCHAR(500)   NOT NULL,
  caption_vi               VARCHAR(200),
  caption_en               VARCHAR(200),
  width                    INT,  -- Bố cục masonry
  height                   INT,
  sort_order               INT            NOT NULL DEFAULT 0,
  is_visible               BOOLEAN        NOT NULL DEFAULT TRUE
);

-- booking_code_counters: Bộ đếm sinh mã đơn theo ngày (BR17). [Mới]
CREATE TABLE booking_code_counters (
  day_key                  CHAR(4)        PRIMARY KEY,  -- ddmm
  last_no                  INT            NOT NULL  -- Tăng bằng UPSERT … RETURNING
);

-- promotions: Mã ưu đãi và chương trình công khai (BR14, FR06.05, FR06.07). [Mới]
CREATE TABLE promotions (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(30)    NOT NULL,  -- UNIQUE upper(code)
  title_vi                 VARCHAR(150),  -- Tiêu đề thẻ ưu đãi P06
  title_en                 VARCHAR(150),
  description              TEXT,  -- Điều kiện hiển thị
  image_url                VARCHAR(500),
  is_public                BOOLEAN        NOT NULL DEFAULT FALSE,  -- Hiện trên P06
  discount_type            VARCHAR(12)    NOT NULL CHECK (discount_type IN ('percent','amount','free_night','gift')),  -- Figma A08: Phần trăm, Số tiền, Giá 1 đêm (STAY3), Quà tặng (LOVE)
  discount_value           NUMERIC(12,2)  CHECK (discount_value > 0),  -- NULL với free_night (tính bằng giá đêm rẻ nhất) và gift
  gift_description         VARCHAR(200),  -- (bổ sung) mô tả quà khi discount_type = gift
  max_discount             INT,  -- Trần khi giảm %
  min_order_amount         INT,
  min_nights               SMALLINT,
  room_type_ids            INT[],  -- NULL = mọi hạng
  excluded_rate_plan_ids   INT[],  -- Mặc định loại trừ Không hoàn hủy
  starts_at                TIMESTAMPTZ    NOT NULL,
  ends_at                  TIMESTAMPTZ    NOT NULL,
  usage_limit              INT,
  used_count               INT            NOT NULL DEFAULT 0,
  per_user_limit           INT,
  is_active                BOOLEAN        NOT NULL DEFAULT TRUE,  -- FALSE = “Tạm dừng”; “Hết hạn” tính từ ends_at hoặc used_count ≥ usage_limit
  created_by               INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm cập nhật
  CHECK (discount_type IN ('free_night','gift') OR discount_value IS NOT NULL),
  CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX promotions_code ON promotions (upper(code));

-- conversations: Phiên chat (UC16). [Mới]
CREATE TABLE conversations (
  id                       UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id               VARCHAR(64)    NOT NULL,  -- Mã ẩn danh trình duyệt
  user_id                  INT            REFERENCES users(id),
  status                   VARCHAR(20)    NOT NULL DEFAULT 'ai' CHECK (status IN ('ai','waiting','with_staff','closed')),
  assigned_to              INT            REFERENCES users(id),  -- Lễ tân
  language                 CHAR(2)        NOT NULL DEFAULT 'vi',  -- FR07.11
  booking_intent           BOOLEAN        NOT NULL DEFAULT FALSE,  -- BR28
  ai_fail_count            SMALLINT       NOT NULL DEFAULT 0,  -- 2 lần → chuyển lễ tân (BR24)
  contact_email            VARCHAR(255),  -- Ngoài giờ hỗ trợ
  contact_phone            VARCHAR(20),
  rating                   SMALLINT       CHECK (rating IN (-1, 1)),  -- 👎 / 👍 (FR07.10)
  feedback                 TEXT,
  last_message_at          TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);
CREATE INDEX conversations_inbox ON conversations (status, last_message_at DESC);

-- bookings: Đơn đặt phòng; giỏ hàng là đơn ở trạng thái holding (UC10). [Đã có + bổ sung cột]
CREATE TABLE bookings (
  id                       SERIAL         PRIMARY KEY,
  code                     VARCHAR(20)    NOT NULL UNIQUE,  -- ML-ddmm-nnnn (BR17); giỏ dùng mã tạm CART-<id>
  cart_token_hash          CHAR(64)       UNIQUE,  -- Hash X-Cart-Token của khách vãng lai
  user_id                  INT            REFERENCES users(id),  -- NULL = khách vãng lai
  check_in                 DATE           NOT NULL,
  check_out                DATE           NOT NULL,  -- CHECK check_out > check_in
  adults                   SMALLINT       NOT NULL DEFAULT 1,
  children                 SMALLINT       NOT NULL DEFAULT 0,
  status                   VARCHAR(20)    NOT NULL CHECK (status IN ('holding','pending_payment','confirmed','checked_in','completed','cancelled','expired','no_show')),  -- Vòng đời SRS 7.2
  payment_status           VARCHAR(20)    NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','pending','paid','partially_refunded','refunded')),
  payment_method           VARCHAR(20)    CHECK (payment_method IN ('vnpay','momo','pay_at_hotel')),
  source                   VARCHAR(20)    NOT NULL DEFAULT 'website' CHECK (source IN ('website','chatbot','reception')),  -- FR04.06
  conversation_id          UUID           REFERENCES conversations(id),  -- Đơn đến từ chatbot (BR28)
  guest_name               VARCHAR(120),  -- Người đặt (FR04.04)
  guest_email              VARCHAR(255),
  guest_phone              VARCHAR(20),
  nationality              CHAR(2),
  arrival_time             VARCHAR(20),  -- Giờ đến dự kiến
  special_requests         VARCHAR(300),  -- ≤ 300 ký tự
  stay_guest_name          VARCHAR(120),  -- Đặt cho người khác
  hold_expires_at          TIMESTAMPTZ,  -- BR09
  room_amount              BIGINT         NOT NULL DEFAULT 0,  -- BR13
  addon_amount             BIGINT         NOT NULL DEFAULT 0,
  subtotal                 BIGINT         NOT NULL DEFAULT 0,
  discount_amount          BIGINT         NOT NULL DEFAULT 0,
  service_fee              BIGINT         NOT NULL DEFAULT 0,  -- 5%
  vat_amount               BIGINT         NOT NULL DEFAULT 0,  -- VAT_PCT (settings), mặc định 10% – BR13 SRS 1.1
  total_amount             BIGINT         NOT NULL DEFAULT 0,
  promotion_id             INT            REFERENCES promotions(id),  -- 1 mã / đơn
  cancelled_at             TIMESTAMPTZ,
  cancel_reason            VARCHAR(255),
  cancelled_by             INT            REFERENCES users(id),
  refund_amount            BIGINT,  -- BR18
  checked_in_at            TIMESTAMPTZ,
  checked_out_at           TIMESTAMPTZ,
  internal_note            TEXT,  -- Ghi chú lễ tân (FR05.02)
  reminder_sent_at         TIMESTAMPTZ,  -- BR27
  survey_sent_at           TIMESTAMPTZ,  -- BR27
  created_by               INT            REFERENCES users(id),  -- (bổ sung theo Figma A03 “Tạo đơn tại quầy”) nhân viên tạo đơn
  version                  INT            NOT NULL DEFAULT 0,  -- Khóa lạc quan
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm cập nhật
  CHECK (check_out > check_in)
);
CREATE INDEX bookings_status_checkin ON bookings (status, check_in);
CREATE INDEX bookings_email ON bookings (lower(guest_email));
CREATE INDEX bookings_created ON bookings (created_at);

-- guest_reviews: (Bổ sung theo Figma P01 mục 07) Đánh giá khách hiển thị trang chủ. [Mới]
CREATE TABLE guest_reviews (
  id                       SERIAL         PRIMARY KEY,
  booking_id               INT            REFERENCES bookings(id),  -- Liên kết khi lấy từ khảo sát (FR10.02)
  guest_name               VARCHAR(120)   NOT NULL,
  country                  CHAR(2),
  rating                   SMALLINT       NOT NULL CHECK (rating BETWEEN 1 AND 5),
  content                  TEXT           NOT NULL,
  source                   VARCHAR(20)    NOT NULL DEFAULT 'survey',  -- survey | manual
  stayed_at                DATE,
  is_published             BOOLEAN        NOT NULL DEFAULT FALSE,  -- Admin duyệt
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- booking_details: Từng phòng trong đơn, tối đa 3 (BR08). [Đã có + bổ sung cột]
CREATE TABLE booking_details (
  id                       SERIAL         PRIMARY KEY,
  booking_id               INT            NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  room_type_id             INT            NOT NULL REFERENCES room_types(id),
  room_id                  INT            REFERENCES rooms(id),  -- Phòng vật lý được gán
  rate_plan_id             INT            REFERENCES rate_plans(id),  -- (bổ sung)
  adults                   SMALLINT       NOT NULL DEFAULT 1,  -- (bổ sung)
  children                 SMALLINT       NOT NULL DEFAULT 0,  -- (bổ sung)
  amount                   BIGINT         NOT NULL DEFAULT 0  -- (bổ sung) tiền phòng sau gói
);
CREATE INDEX booking_details_room ON booking_details (room_id);
CREATE INDEX booking_details_booking ON booking_details (booking_id);

-- booking_nights: Giá từng đêm đã chốt (BR11). [Mới]
CREATE TABLE booking_nights (
  booking_detail_id        INT            NOT NULL REFERENCES booking_details(id) ON DELETE CASCADE,  -- PK
  stay_date                DATE           NOT NULL,  -- PK
  season_code              VARCHAR(20),
  is_weekend               BOOLEAN        NOT NULL DEFAULT FALSE,
  base_price               INT            NOT NULL,  -- Giá mùa + phụ thu
  plan_price               INT            NOT NULL,  -- Giá sau gói
  PRIMARY KEY (booking_detail_id, stay_date)
);

-- booking_addons: Dịch vụ thêm của đơn. [Mới]
CREATE TABLE booking_addons (
  booking_id               INT            NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,  -- PK
  addon_id                 INT            NOT NULL REFERENCES addons(id),  -- PK
  quantity                 SMALLINT       NOT NULL CHECK (quantity > 0),
  unit_price               INT            NOT NULL,  -- Giá chốt
  amount                   BIGINT         NOT NULL,
  PRIMARY KEY (booking_id, addon_id)
);

-- room_locks: Khóa giữ 10 phút và khóa bảo trì (BR09, BR22). [Đã có + bổ sung cột]
CREATE TABLE room_locks (
  id                       SERIAL         PRIMARY KEY,
  room_id                  INT            NOT NULL REFERENCES rooms(id),
  booking_id               INT            REFERENCES bookings(id) ON DELETE CASCADE,  -- (bổ sung) giỏ sở hữu khóa hold
  start_date               DATE           NOT NULL,  -- Đêm đầu
  end_date                 DATE           NOT NULL,  -- Ngày trả (không tính đêm)
  lock_type                VARCHAR(20)    NOT NULL CHECK (lock_type IN ('hold','maintenance')),
  expires_at               TIMESTAMPTZ,  -- Bắt buộc với hold
  reason                   VARCHAR(255),  -- Bắt buộc với maintenance
  created_by               INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  CHECK (lock_type <> 'hold' OR expires_at IS NOT NULL),
  CHECK (lock_type <> 'maintenance' OR reason IS NOT NULL),
  EXCLUDE USING gist (room_id WITH =, daterange(start_date, end_date) WITH &&)
);
CREATE INDEX room_locks_room_dates ON room_locks (room_id, start_date, end_date);

-- booking_status_history: Lịch sử chuyển trạng thái (FR05.02 nhật ký thao tác). [Mới]
CREATE TABLE booking_status_history (
  id                       BIGSERIAL      PRIMARY KEY,
  booking_id               INT            NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status              VARCHAR(20),
  to_status                VARCHAR(20)    NOT NULL,
  actor_type               VARCHAR(10)    NOT NULL CHECK (actor_type IN ('guest','staff','system','gateway')),
  actor_id                 INT            REFERENCES users(id),
  note                     VARCHAR(255),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX bsh_booking ON booking_status_history (booking_id, created_at);

-- payments: Mỗi lần thanh toán (UC12). [Mới]
CREATE TABLE payments (
  id                       SERIAL         PRIMARY KEY,
  booking_id               INT            NOT NULL REFERENCES bookings(id),
  provider                 VARCHAR(20)    NOT NULL CHECK (provider IN ('vnpay','momo','pay_at_hotel')),
  txn_ref                  VARCHAR(40)    NOT NULL UNIQUE,  -- Gửi cổng: <mã đơn>-<lần>
  amount                   BIGINT         NOT NULL,  -- Bằng total_amount
  status                   VARCHAR(20)    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled','expired')),
  gateway_txn_no           VARCHAR(40),  -- Mã giao dịch phía cổng
  bank_code                VARCHAR(20),
  card_type                VARCHAR(20),
  paid_at                  TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);
CREATE INDEX payments_booking ON payments (booking_id, status);

-- payment_events: Lưu nguyên văn create/IPN/return để đối soát (BR16). [Mới]
CREATE TABLE payment_events (
  id                       BIGSERIAL      PRIMARY KEY,
  payment_id               INT            NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  kind                     VARCHAR(10)    NOT NULL CHECK (kind IN ('create','ipn','return','refund')),
  payload                  JSONB          NOT NULL,
  signature_valid          BOOLEAN,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- refunds: Hoàn tiền (FR05.03, BR18). [Mới]
CREATE TABLE refunds (
  id                       SERIAL         PRIMARY KEY,
  payment_id               INT            NOT NULL REFERENCES payments(id),
  amount                   BIGINT         NOT NULL CHECK (amount > 0),
  reason                   VARCHAR(255),
  status                   VARCHAR(10)    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  processed_by             INT            REFERENCES users(id),
  processed_at             TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- promotion_usages: Lượt dùng mã gắn với đơn. [Mới]
CREATE TABLE promotion_usages (
  id                       SERIAL         PRIMARY KEY,
  promotion_id             INT            NOT NULL REFERENCES promotions(id),
  booking_id               INT            NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,  -- 1 mã / đơn
  email                    VARCHAR(255)   NOT NULL,  -- Đếm per_user_limit
  amount                   BIGINT         NOT NULL,  -- Số tiền giảm
  status                   VARCHAR(10)    NOT NULL CHECK (status IN ('applied','consumed','released')),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- email_logs: Nhật ký email (FR04.10, FR10.01–03). [Mới]
CREATE TABLE email_logs (
  id                       BIGSERIAL      PRIMARY KEY,
  booking_id               INT            REFERENCES bookings(id),
  user_id                  INT            REFERENCES users(id),
  to_email                 VARCHAR(255)   NOT NULL,
  type                     VARCHAR(30)    NOT NULL,  -- booking_confirmed | cancelled | checkin_reminder | survey | otp | reset_password | invite
  status                   VARCHAR(10)    NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  attempts                 SMALLINT       NOT NULL DEFAULT 0,  -- Tối đa 3
  provider_id              VARCHAR(100),
  error                    TEXT,
  sent_at                  TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX email_once ON email_logs (booking_id, type) WHERE type IN ('checkin_reminder','survey');

-- messages: Tin nhắn (đã che PII – BR25). [Mới]
CREATE TABLE messages (
  id                       BIGSERIAL      PRIMARY KEY,
  conversation_id          UUID           NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender                   VARCHAR(10)    NOT NULL CHECK (sender IN ('guest','ai','staff','system')),
  staff_id                 INT            REFERENCES users(id),
  content_masked           TEXT           NOT NULL,
  cards                    JSONB,  -- Room Card, quick replies
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX messages_conv ON messages (conversation_id, created_at);

-- handoffs: Chuyển lễ tân (UC17, UC19). [Mới]
CREATE TABLE handoffs (
  id                       SERIAL         PRIMARY KEY,
  conversation_id          UUID           NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  reason                   VARCHAR(20)    NOT NULL CHECK (reason IN ('requested','complaint','ai_failed','out_of_scope')),
  requested_at             TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- > 3 phút tô đỏ
  claimed_by               INT            REFERENCES users(id),
  claimed_at               TIMESTAMPTZ,
  closed_at                TIMESTAMPTZ,
  outcome                  VARCHAR(20)  -- resolved | returned_to_ai | callback
);

-- ai_traces: Nhật ký AI (FR07.09, A09). [Mới]
CREATE TABLE ai_traces (
  message_id               BIGINT         PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,  -- Tin AI
  question_masked          TEXT,
  latency_ms               INT            NOT NULL,  -- SLA ≤ 5 giây
  cache_hit                BOOLEAN        NOT NULL DEFAULT FALSE,
  sources                  JSONB,  -- [{type: faq|chunk, id, score}]
  tool_calls               JSONB,
  model                    VARCHAR(60),
  prompt_tokens            INT,
  completion_tokens        INT,
  flagged                  BOOLEAN        NOT NULL DEFAULT FALSE  -- Admin đánh dấu sai
);

-- knowledge_docs: Tài liệu tri thức (UC27). [Mới]
CREATE TABLE knowledge_docs (
  id                       SERIAL         PRIMARY KEY,
  file_name                VARCHAR(255)   NOT NULL,
  mime                     VARCHAR(100)   NOT NULL,  -- pdf | txt | docx
  size_bytes               INT            NOT NULL,
  topic                    VARCHAR(40),  -- Chính sách, Tiện ích, Khu vực…
  storage_path             VARCHAR(500)   NOT NULL,
  status                   VARCHAR(12)    NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','ready','error','archived')),  -- BR26
  version                  INT            NOT NULL DEFAULT 1,
  replaces_id              INT            REFERENCES knowledge_docs(id),
  error_message            TEXT,
  uploaded_by              INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);

-- knowledge_chunks: Đoạn tri thức + vector (pgvector). [Mới]
CREATE TABLE knowledge_chunks (
  id                       BIGSERIAL      PRIMARY KEY,
  doc_id                   INT            NOT NULL REFERENCES knowledge_docs(id) ON DELETE CASCADE,
  chunk_index              INT            NOT NULL,
  content                  TEXT           NOT NULL,
  token_count              INT,
  embedding                VECTOR(768)    NOT NULL  -- Số chiều theo model embedding
);
CREATE INDEX knowledge_chunks_vec ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

-- faqs: FAQ ưu tiên (BR26). [Mới]
CREATE TABLE faqs (
  id                       SERIAL         PRIMARY KEY,
  question                 TEXT           NOT NULL,
  answer                   TEXT           NOT NULL,
  topic                    VARCHAR(40),
  language                 CHAR(2)        NOT NULL DEFAULT 'vi',
  embedding                VECTOR(768),
  is_active                BOOLEAN        NOT NULL DEFAULT TRUE,
  updated_by               INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);
CREATE INDEX faqs_vec ON faqs USING hnsw (embedding vector_cosine_ops);

-- canned_replies: (Bổ sung theo Figma A05) Câu trả lời mẫu của lễ tân, gõ “/” để chèn. [Mới]
CREATE TABLE canned_replies (
  id                       SERIAL         PRIMARY KEY,
  shortcut                 VARCHAR(30)    NOT NULL UNIQUE,  -- vd /checkin
  content                  TEXT           NOT NULL,
  created_by               INT            REFERENCES users(id),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- settings: Tham số cấu hình (VAT, phí DV, giờ nhận/trả, giờ hỗ trợ, thông tin liên hệ). [Mới]
CREATE TABLE settings (
  key                      VARCHAR(60)    PRIMARY KEY,
  value                    JSONB          NOT NULL,
  updated_by               INT            REFERENCES users(id),
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- audit_logs: Nhật ký thao tác quản trị (PF04.3). [Mới]
CREATE TABLE audit_logs (
  id                       BIGSERIAL      PRIMARY KEY,
  actor_id                 INT            REFERENCES users(id),
  action                   VARCHAR(60)    NOT NULL,  -- vd rates.bulk_update
  entity                   VARCHAR(40)    NOT NULL,
  entity_id                VARCHAR(40),
  before                   JSONB,
  after                    JSONB,
  ip                       INET,
  request_id               VARCHAR(40),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX audit_entity ON audit_logs (entity, entity_id);

-- notifications: (Bổ sung theo Figma topbar quản trị “Thông báo (3)”) Thông báo cho nhân viên. [Mới]
CREATE TABLE notifications (
  id                       BIGSERIAL      PRIMARY KEY,
  user_id                  INT            REFERENCES users(id) ON DELETE CASCADE,  -- NULL = gửi theo vai trò
  role_code                VARCHAR(30),  -- receptionist | admin
  type                     VARCHAR(30)    NOT NULL,  -- booking_new | handoff_waiting | payment_failed | doc_index_error
  title                    VARCHAR(200)   NOT NULL,
  link                     VARCHAR(300),  -- vd /admin/don-dat-phong?code=ML-2701-0042
  read_at                  TIMESTAMPTZ,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR role_code IS NOT NULL)
);
CREATE INDEX notifications_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;

-- contact_messages: Form liên hệ P08 và yêu cầu gọi lại ngoài giờ từ chatbot. [Mới]
CREATE TABLE contact_messages (
  id                       SERIAL         PRIMARY KEY,
  name                     VARCHAR(120)   NOT NULL,
  email                    VARCHAR(255)   NOT NULL,
  phone                    VARCHAR(20),
  subject                  VARCHAR(40),
  content                  TEXT           NOT NULL,
  source                   VARCHAR(20)    NOT NULL DEFAULT 'contact_form',  -- contact_form | chatbot_callback
  conversation_id          UUID           REFERENCES conversations(id),
  status                   VARCHAR(10)    NOT NULL DEFAULT 'new' CHECK (status IN ('new','handled')),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- newsletter_subscribers: Đăng ký nhận tin ở footer. [Mới]
CREATE TABLE newsletter_subscribers (
  id                       SERIAL         PRIMARY KEY,
  email                    VARCHAR(255)   NOT NULL UNIQUE,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),
  unsubscribed_at          TIMESTAMPTZ
);

-- schema_migrations: Theo dõi migration đã chạy. [Đã có]
CREATE TABLE schema_migrations (
  name                     VARCHAR(200)   PRIMARY KEY,  -- Tên tệp migration, vd 002_dat_phong_gia.sql
  applied_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);
