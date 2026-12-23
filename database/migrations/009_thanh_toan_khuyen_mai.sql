-- MB01-111: Payments, Transactions, Promotions, BookingPromotions.
-- Theo thiết kế CSDL v1.1, tên bảng theo Jira và SRS 7.3: transactions gộp payment_events + refunds của bản thiết kế,
-- booking_promotions là promotion_usages. Tiền dùng INT (VNĐ) như các cột tiền của bookings ở 006.

-- ===== payments: mỗi lần khách bấm thanh toán là một dòng (UC12) =====
CREATE TABLE payments (
  id              SERIAL PRIMARY KEY,
  booking_id      INT NOT NULL REFERENCES bookings(id),   -- không CASCADE: không được xóa đơn đã có giao dịch tiền
  provider        VARCHAR(20) NOT NULL CHECK (provider IN ('vnpay', 'momo', 'pay_at_hotel')),
  txn_ref         VARCHAR(40) NOT NULL UNIQUE,            -- mã gửi cổng: <mã đơn>-<lần>
  amount          INT NOT NULL CHECK (amount > 0),        -- bằng bookings.total_amount lúc tạo
  status          VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'expired')),
  gateway_txn_no  VARCHAR(40),                            -- mã giao dịch phía cổng
  bank_code       VARCHAR(20),
  card_type       VARCHAR(20),
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payments_paid_has_time CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);
CREATE INDEX payments_booking ON payments (booking_id, status);
-- BR16: một đơn chỉ được ghi nhận thanh toán thành công một lần
CREATE UNIQUE INDEX payments_one_paid ON payments (booking_id) WHERE status = 'paid';

-- ===== transactions: nhật ký trao đổi với cổng (BR16) và yêu cầu hoàn tiền (BR18) =====
CREATE TABLE transactions (
  id               BIGSERIAL PRIMARY KEY,
  payment_id       INT NOT NULL REFERENCES payments(id),
  kind             VARCHAR(10) NOT NULL CHECK (kind IN ('create', 'ipn', 'return', 'refund')),
  status           VARCHAR(10) NOT NULL DEFAULT 'done' CHECK (status IN ('pending', 'done', 'failed')),
  amount           INT CHECK (amount > 0),
  payload          JSONB NOT NULL DEFAULT '{}'::jsonb,    -- nguyên văn dữ liệu gửi / nhận để đối soát
  signature_valid  BOOLEAN,                               -- chỉ có nghĩa với ipn, return
  reason           VARCHAR(255),
  processed_by     INT REFERENCES users(id),              -- nhân viên xử lý hoàn tiền
  processed_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT transactions_refund_amount CHECK (kind <> 'refund' OR amount IS NOT NULL)
);
CREATE INDEX transactions_payment ON transactions (payment_id, kind);
CREATE INDEX transactions_refund_queue ON transactions (created_at) WHERE kind = 'refund' AND status <> 'done';

-- ===== promotions: mã ưu đãi (BR14, quy tắc MB01-112) =====
CREATE TABLE promotions (
  id                      SERIAL PRIMARY KEY,
  code                    VARCHAR(20) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{4,20}$'),   -- R2: luôn lưu chữ in hoa
  title_vi                VARCHAR(150) NOT NULL,
  title_en                VARCHAR(150),
  description             TEXT,
  image_url               VARCHAR(500),
  is_public               BOOLEAN NOT NULL DEFAULT FALSE,        -- hiện ở trang Ưu đãi P06
  discount_type           VARCHAR(12) NOT NULL CHECK (discount_type IN ('percent', 'amount', 'free_night', 'gift')),
  discount_value          NUMERIC(12,2) CHECK (discount_value > 0),   -- % hoặc VNĐ; NULL với free_night, gift
  gift_description        VARCHAR(200),
  max_discount            INT CHECK (max_discount > 0),          -- trần khi giảm %
  min_order_amount        INT CHECK (min_order_amount > 0),      -- trên tạm tính trước giảm (R7)
  min_nights              SMALLINT CHECK (min_nights > 0),
  room_type_ids           INT[],                                 -- NULL = mọi hạng (R8)
  excluded_rate_plan_ids  INT[],                                 -- mặc định loại trừ Không hoàn hủy (R6)
  stay_season_codes       VARCHAR(20)[],                         -- NULL = mọi mùa; vd {low} với LOWSEASON300 (R11)
  excluded_season_codes   VARCHAR(20)[],                         -- vd {holiday} với STAY3 (R11)
  starts_at               TIMESTAMPTZ NOT NULL,
  ends_at                 TIMESTAMPTZ NOT NULL,
  usage_limit             INT CHECK (usage_limit > 0),           -- NULL = không giới hạn tổng
  used_count              INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),   -- tăng khi đơn xác nhận, giảm khi hủy (R9)
  per_user_limit          INT CHECK (per_user_limit > 0),
  is_active               BOOLEAN NOT NULL DEFAULT TRUE,         -- FALSE = tạm dừng (R12)
  created_by              INT REFERENCES users(id),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT promotions_period CHECK (ends_at > starts_at),
  CONSTRAINT promotions_value CHECK (discount_type IN ('free_night', 'gift') OR discount_value IS NOT NULL),
  CONSTRAINT promotions_percent CHECK (discount_type <> 'percent' OR (discount_value <= 100 AND max_discount IS NOT NULL)),  -- R5
  CONSTRAINT promotions_gift CHECK (discount_type <> 'gift' OR gift_description IS NOT NULL)
);

-- ===== booking_promotions: mã gắn với đơn, để đếm và hoàn lượt =====
CREATE TABLE booking_promotions (
  id               SERIAL PRIMARY KEY,
  booking_id       INT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,   -- mỗi đơn một mã (R1)
  promotion_id     INT NOT NULL REFERENCES promotions(id),
  user_id          INT REFERENCES users(id),
  email            VARCHAR(255),                          -- đếm lượt của khách vãng lai (R10); có khi đặt đơn
  discount_amount  INT NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  status           VARCHAR(10) NOT NULL DEFAULT 'applied'
                   CHECK (status IN ('applied', 'consumed', 'released')),   -- đang áp | đã trừ lượt | đã hoàn lượt
  applied_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  consumed_at      TIMESTAMPTZ,
  released_at      TIMESTAMPTZ
);
CREATE INDEX booking_promotions_usage ON booking_promotions (promotion_id, status);
