-- MB01-100: Giỏ đặt phòng. Giỏ = bookings ở trạng thái holding (Thiết kế CSDL v1.1, mục E), không có bảng carts riêng.
-- Khách vãng lai thao tác giỏ bằng header X-Cart-Token; CSDL chỉ lưu SHA-256 của token.
ALTER TABLE bookings
  ADD COLUMN cart_token_hash CHAR(64) UNIQUE;

-- Mỗi phòng trong giỏ có thể chọn gói giá riêng (FR04.01, PATCH /carts/{id}/rooms/{detailId}).
-- bookings.rate_plan_id giữ gói của phòng đầu tiên để các báo cáo cũ vẫn đọc được.
ALTER TABLE booking_details
  ADD COLUMN rate_plan_id INT REFERENCES rate_plans(id);
