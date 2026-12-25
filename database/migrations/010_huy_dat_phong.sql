-- MB01-116: thông tin hủy đơn (UC15, BR18). cancelled_at, cancel_reason đã có từ 006.
ALTER TABLE bookings
  ADD COLUMN cancelled_by   INT REFERENCES users(id),                                -- NULL khi khách vãng lai tự hủy
  ADD COLUMN cancel_note    VARCHAR(255),
  ADD COLUMN cancel_fee     INT NOT NULL DEFAULT 0 CHECK (cancel_fee >= 0),          -- phí hủy; đơn trả tại khách sạn thì lễ tân thu
  ADD COLUMN refund_amount  INT NOT NULL DEFAULT 0 CHECK (refund_amount >= 0);       -- số tiền phải hoàn cho khách
