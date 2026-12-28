-- MB01-106: mỗi khách giữ tối đa MAX_CARTS_PER_GUEST giỏ cùng lúc (Nam chốt 28/12/2026: 2 giỏ).
-- Khách đã đăng nhập đếm theo user_id. Khách vãng lai đếm theo địa chỉ IP: chỉ lưu HMAC-SHA256 của IP, không lưu IP gốc.
ALTER TABLE bookings
  ADD COLUMN guest_key CHAR(64);

CREATE INDEX idx_bookings_guest_key ON bookings (guest_key)
  WHERE guest_key IS NOT NULL AND status IN ('holding', 'pending_payment');

INSERT INTO settings (key, value) VALUES ('MAX_CARTS_PER_GUEST', '2') ON CONFLICT (key) DO NOTHING;
