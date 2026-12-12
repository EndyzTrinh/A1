const { freeRoomCondition, BLOCKING_BOOKING_STATUSES } = require('../rooms/rooms.repository');

// Mọi hàm nhận `client` để chạy chung một transaction.

async function findRoomTypesBySlug(client, slugs) {
  const { rows } = await client.query(
    'SELECT id, slug, name_vi AS name, max_adults, max_children FROM room_types WHERE is_visible = TRUE AND slug = ANY($1)',
    [slugs],
  );
  return rows;
}

async function holdMinutes(client) {
  const { rows } = await client.query("SELECT value FROM settings WHERE key = 'HOLD_MINUTES'");
  return Number(rows[0]?.value ?? 10);
}

/**
 * Khóa theo hạng phòng đến hết transaction. Người giữ sau phải chờ người trước COMMIT rồi mới tìm phòng trống,
 * nên không thể cùng lấy một phòng. (Chỉ FOR UPDATE SKIP LOCKED trên rooms là chưa đủ ở mức READ COMMITTED.)
 * Gọi theo id tăng dần để hai yêu cầu nhiều hạng phòng không khóa chéo nhau.
 */
async function lockRoomType(client, roomTypeId) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('booking_hold'), $1)", [roomTypeId]);
}

async function findFreeRoomIds(client, { checkIn, checkOut }, roomTypeId, limit) {
  const { rows } = await client.query(
    `SELECT r.id FROM rooms r
      WHERE r.status = 'active' AND r.room_type_id = $3
        AND ${freeRoomCondition(4)}
      ORDER BY r.id
      LIMIT $5`,
    [checkIn, checkOut, roomTypeId, BLOCKING_BOOKING_STATUSES, limit],
  );
  return rows.map((r) => r.id);
}

/** Tạo đơn trạng thái holding; mã ML-ddmm-nnnn (BR17) lấy số thứ tự từ id nên không trùng. */
async function insertHoldingBooking(client, { userId, stay, adults, children, minutes, ddmm }) {
  const { rows } = await client.query(
    `INSERT INTO bookings (id, code, user_id, check_in, check_out, adults, children, status, hold_expires_at)
     SELECT n, 'ML-' || $1 || '-' || lpad(n::text, greatest(4, length(n::text)), '0'), $2, $3, $4, $5, $6,
            'holding', now() + make_interval(mins => $7)
       FROM (SELECT nextval(pg_get_serial_sequence('bookings', 'id'))::int AS n) s
     RETURNING id, code, hold_expires_at`,
    [ddmm, userId, stay.checkIn, stay.checkOut, adults, children, minutes],
  );
  return rows[0];
}

async function insertRoom(client, booking, stay, room) {
  await client.query('INSERT INTO booking_details (booking_id, room_type_id, room_id, adults, children) VALUES ($1, $2, $3, $4, $5)', [
    booking.id,
    room.roomTypeId,
    room.roomId,
    room.adults,
    room.children,
  ]);
  await client.query(
    `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at, booking_id)
     VALUES ($1, $2, $3, 'hold', $4, $5)`,
    [room.roomId, stay.checkIn, stay.checkOut, booking.hold_expires_at, booking.id],
  );
}

/**
 * Đơn đang giữ hoặc chờ thanh toán mà chưa trả tiền, đã quá hạn giữ (BR09): chuyển sang expired và xóa khóa.
 * Một câu lệnh nên nguyên tử. Trả về số đơn vừa hết hạn.
 */
async function expireOverdue(client) {
  const { rows } = await client.query(
    `WITH done AS (
       UPDATE bookings SET status = 'expired', updated_at = now()
        WHERE status IN ('holding', 'pending_payment') AND payment_status = 'unpaid' AND hold_expires_at <= now()
       RETURNING id
     ), freed AS (
       DELETE FROM room_locks
        WHERE lock_type = 'hold'
          AND (booking_id IN (SELECT id FROM done) OR (booking_id IS NULL AND expires_at <= now()))
     )
     SELECT COUNT(*)::int AS n FROM done`,
  );
  return rows[0].n;
}

/** Đọc đơn và khóa dòng đến hết transaction, để job không đổi trạng thái giữa chừng. */
async function findBookingForUpdate(client, code) {
  const { rows } = await client.query('SELECT id, status, payment_status FROM bookings WHERE code = $1 FOR UPDATE', [code]);
  return rows[0];
}

async function cancelBooking(client, id, reason) {
  await client.query(
    "UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2, updated_at = now() WHERE id = $1",
    [id, reason],
  );
  await client.query("DELETE FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [id]);
}

module.exports = {
  expireOverdue,
  findBookingForUpdate,
  cancelBooking,
  findRoomTypesBySlug,
  holdMinutes,
  lockRoomType,
  findFreeRoomIds,
  insertHoldingBooking,
  insertRoom,
};
