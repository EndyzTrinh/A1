-- MB01-101: CSDL không cho hai khóa giữ (hold) chồng ngày trên cùng một phòng. Đây là lớp chặn cuối:
-- giỏ đặt phòng đã xếp hàng bằng advisory lock (MB01-103), ràng buộc này bảo vệ cả những đường ghi khác về sau
-- (đặt tại quầy, chatbot, sửa dữ liệu tay). Khóa bảo trì được phép chồng nhau nên không tính.
-- Ràng buộc không biết "hết hạn" (không dùng được now()), nên khóa quá hạn phải được xóa trước khi khóa lại phòng.
CREATE EXTENSION IF NOT EXISTS btree_gist;

DELETE FROM room_locks WHERE lock_type = 'hold' AND expires_at <= now();

ALTER TABLE room_locks
  ADD CONSTRAINT room_locks_no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(start_date, end_date) WITH &&)
  WHERE (lock_type = 'hold');
