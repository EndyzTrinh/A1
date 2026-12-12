-- MB01-98: mở rộng Bookings, BookingDetails, RoomLocks; thêm booking_addons.
-- Các bảng ở 001 chỉ ở mức tối thiểu cho kiểm tra phòng trống (BR10). Migration này bổ sung đủ cho luồng đặt phòng
-- (Giỏ đặt phòng MB01-100, tính giá MB01-104, khóa giữ phòng 10 phút MB01-103, thanh toán, tra cứu và hủy đơn MB01-116).
-- Mọi cột mới đều có DEFAULT hoặc cho phép NULL nên dữ liệu và test cũ vẫn chạy.

-- ===== bookings =====
ALTER TABLE bookings
  -- Khách đặt không cần tài khoản (user_id có thể NULL), nên lưu thông tin liên hệ ngay trên đơn
  ADD COLUMN guest_name        VARCHAR(120),
  ADD COLUMN guest_email       VARCHAR(255),
  ADD COLUMN guest_phone       VARCHAR(20),
  ADD COLUMN special_requests  VARCHAR(500),
  ADD COLUMN rate_plan_id      INT REFERENCES rate_plans(id),
  ADD COLUMN nights            INT GENERATED ALWAYS AS (check_out - check_in) STORED,
  -- Tiền (VNĐ, số nguyên). Tỷ lệ phí dịch vụ và VAT được chụp lại lúc đặt vì cấu hình có thể đổi về sau (BR13).
  ADD COLUMN room_subtotal     INT NOT NULL DEFAULT 0 CHECK (room_subtotal >= 0),   -- tiền phòng các đêm, các phòng
  ADD COLUMN addons_subtotal   INT NOT NULL DEFAULT 0 CHECK (addons_subtotal >= 0),
  ADD COLUMN promo_code        VARCHAR(30),
  ADD COLUMN discount_amount   INT NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  ADD COLUMN service_fee_pct   NUMERIC(5,2) NOT NULL DEFAULT 5,
  ADD COLUMN service_fee       INT NOT NULL DEFAULT 0 CHECK (service_fee >= 0),
  ADD COLUMN vat_pct           NUMERIC(5,2) NOT NULL DEFAULT 10,
  ADD COLUMN vat_amount        INT NOT NULL DEFAULT 0 CHECK (vat_amount >= 0),
  ADD COLUMN total_amount      INT NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  -- Thanh toán
  ADD COLUMN payment_method    VARCHAR(20) CHECK (payment_method IN ('vnpay', 'momo', 'pay_at_hotel')),
  ADD COLUMN payment_status    VARCHAR(20) NOT NULL DEFAULT 'unpaid'
             CHECK (payment_status IN ('unpaid', 'paid', 'refunded', 'partially_refunded')),
  ADD COLUMN paid_at           TIMESTAMPTZ,
  -- Vòng đời
  ADD COLUMN hold_expires_at   TIMESTAMPTZ,                                          -- hết giờ giữ phòng (BR09)
  ADD COLUMN cancelled_at      TIMESTAMPTZ,
  ADD COLUMN cancel_reason     VARCHAR(255),
  ADD COLUMN updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD CONSTRAINT bookings_adults_children CHECK (adults >= 1 AND children >= 0),
  ADD CONSTRAINT bookings_paid_has_time CHECK (payment_status <> 'paid' OR paid_at IS NOT NULL);

CREATE INDEX bookings_user ON bookings (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX bookings_status_checkin ON bookings (status, check_in);
CREATE INDEX bookings_guest_email ON bookings (lower(guest_email)) WHERE guest_email IS NOT NULL;  -- tra cứu đơn của khách vãng lai
CREATE INDEX bookings_hold_expiry ON bookings (hold_expires_at) WHERE status = 'holding';          -- job dọn đơn hết giờ giữ

-- ===== booking_details: mỗi dòng là một phòng của đơn =====
ALTER TABLE booking_details
  ADD COLUMN adults          SMALLINT NOT NULL DEFAULT 1 CHECK (adults >= 1),
  ADD COLUMN children        SMALLINT NOT NULL DEFAULT 0 CHECK (children >= 0),
  ADD COLUMN price_per_night INT NOT NULL DEFAULT 0 CHECK (price_per_night >= 0),   -- bình quân các đêm
  ADD COLUMN subtotal        INT NOT NULL DEFAULT 0 CHECK (subtotal >= 0),           -- tiền phòng cả kỳ lưu trú
  ADD COLUMN nightly_prices  JSONB;                                                  -- [{ "date": "2027-01-04", "price": 2500000 }], giá từng đêm tại thời điểm đặt

-- ===== booking_addons: dịch vụ thêm khách chọn cho đơn =====
CREATE TABLE booking_addons (
  id          SERIAL PRIMARY KEY,
  booking_id  INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  addon_id    INT NOT NULL REFERENCES addons(id),
  quantity    SMALLINT NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  unit_price  INT NOT NULL CHECK (unit_price >= 0),     -- đơn giá tại thời điểm đặt
  total_price INT NOT NULL CHECK (total_price >= 0),
  -- Nhận phòng sớm và Trả phòng muộn cần khách sạn xác nhận (addons.requires_confirmation)
  status      VARCHAR(25) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'pending_confirmation', 'rejected')),
  note        VARCHAR(255),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (booking_id, addon_id)
);
CREATE INDEX booking_addons_addon ON booking_addons (addon_id);

-- ===== room_locks: gắn khóa giữ phòng với đơn để nhả khóa khi đơn xong, hủy hoặc hết giờ =====
ALTER TABLE room_locks
  ADD COLUMN booking_id INT REFERENCES bookings(id) ON DELETE CASCADE;
CREATE INDEX room_locks_booking ON room_locks (booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX room_locks_hold_expiry ON room_locks (expires_at) WHERE lock_type = 'hold';
