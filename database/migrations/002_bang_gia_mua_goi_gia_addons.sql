-- MB01-98, MB01-99: mùa giá, lịch mùa, giá ghi đè theo ngày, gói giá, dịch vụ thêm, tham số hệ thống.
-- Lấy nguyên định nghĩa từ database-api/schema_full.sql (thiết kế CSDL v1.1).
-- Bảng giá: giá đêm = base_price × (1 + seasons.adjust_pct/100) × (1 + weekend_surcharge_pct/100 nếu đêm thứ Sáu, thứ Bảy) (BR11).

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
  max_quantity             SMALLINT,  -- FR06.04 (SRS 1.1): Đón sân bay 2/đơn, Ăn sáng thêm 4/phòng, Spa 4/đơn, Trang trí 1/đơn, Nhận sớm 1/đơn, Trả muộn 1/đơn
  limit_scope              VARCHAR(12)    NOT NULL DEFAULT 'per_booking' CHECK (limit_scope IN ('per_booking','per_room')),  -- (bổ sung theo Figma A07) giới hạn tính theo đơn hay theo phòng
  price_on_request         BOOLEAN        NOT NULL DEFAULT FALSE,  -- (bổ sung theo Figma A07) “Theo tình trạng” – Nhận phòng sớm
  requires_confirmation    BOOLEAN        NOT NULL DEFAULT FALSE,  -- Nhận phòng sớm
  is_active                BOOLEAN        NOT NULL DEFAULT TRUE,
  sort_order               INT            NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT now(),  -- Thời điểm tạo
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()  -- Thời điểm cập nhật
);

-- settings: Tham số cấu hình (VAT, phí DV, giờ nhận/trả, giờ hỗ trợ, thông tin liên hệ). [Mới]
CREATE TABLE settings (
  key                      VARCHAR(60)    PRIMARY KEY,
  value                    JSONB          NOT NULL,
  updated_by               INT            REFERENCES users(id),
  updated_at               TIMESTAMPTZ    NOT NULL DEFAULT now()
);

