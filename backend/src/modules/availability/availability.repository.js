const db = require('../../db');

// MB01-103: Thuật toán kiểm tra phòng trống theo khoảng ngày (BR10, Đặc tả Backend mục 6.1).
//
// Một phòng vật lý BẬN trong khoảng [checkIn, checkOut) nếu có bản ghi giao khoảng ngày
// (start < checkOut AND end > checkIn) thuộc một trong các loại:
//   1. khóa bảo trì (room_locks.lock_type = 'maintenance');
//   2. khóa giữ phòng còn hạn (lock_type = 'hold' AND expires_at > now());
//   3. chi tiết đơn ở trạng thái chặn phòng: pending_payment, confirmed, checked_in,
//      và holding CÒN HẠN (hold_expires_at > now() hoặc chưa ghi hạn).
// Giỏ/khóa đã quá hạn được coi là trống ngay, không chờ job releaseHolds (MB01-102) chạy
// (bộ dữ liệu kiểm thử MB01-79, TB11).

const BLOCKING_BOOKING_STATUSES = ['holding', 'pending_payment', 'confirmed', 'checked_in'];

/**
 * Điều kiện SQL "phòng r trống trong [$from, $to)". `excludeBookingId` để giỏ đang sửa
 * không tự chặn chính nó (null = không loại trừ).
 */
function freeRoomSql({ room = 'r', from, to, statuses, exclude }) {
  return `NOT EXISTS (
            SELECT 1 FROM room_locks l
             WHERE l.room_id = ${room}.id
               AND l.start_date < ${to} AND l.end_date > ${from}
               AND (l.lock_type = 'maintenance' OR l.expires_at > now())
               AND (l.booking_id IS NULL OR ${exclude}::int IS NULL OR l.booking_id <> ${exclude}::int))
          AND NOT EXISTS (
            SELECT 1 FROM booking_details d JOIN bookings b ON b.id = d.booking_id
             WHERE d.room_id = ${room}.id
               AND b.status = ANY(${statuses})
               AND (b.status <> 'holding' OR b.hold_expires_at IS NULL OR b.hold_expires_at > now())
               AND b.check_in < ${to} AND b.check_out > ${from}
               AND (${exclude}::int IS NULL OR b.id <> ${exclude}::int))`;
}

/** Số phòng còn trống của từng hạng cho MỌI đêm trong [checkIn, checkOut). */
async function countAvailableRooms(checkIn, checkOut, roomTypeIds, { excludeBookingId = null, client = db } = {}) {
  if (!roomTypeIds.length) return new Map();
  const { rows } = await client.query(
    `SELECT r.room_type_id, COUNT(*)::int AS available
       FROM rooms r
      WHERE r.status = 'active'
        AND r.room_type_id = ANY($3)
        AND ${freeRoomSql({ from: '$1', to: '$2', statuses: '$4', exclude: '$5' })}
      GROUP BY r.room_type_id`,
    [checkIn, checkOut, roomTypeIds, BLOCKING_BOOKING_STATUSES, excludeBookingId],
  );
  return new Map(rows.map((r) => [r.room_type_id, r.available]));
}

/**
 * Lịch phòng trống từng đêm trong [from, to) cho một hoặc nhiều hạng (lịch chọn ngày P04).
 * Trả Map roomTypeId -> [{ date, available }].
 */
async function nightlyAvailability(from, to, roomTypeIds) {
  if (!roomTypeIds.length) return new Map();
  const { rows } = await db.query(
    `SELECT r.room_type_id, to_char(n.d, 'YYYY-MM-DD') AS date,
            COUNT(*) FILTER (WHERE ${freeRoomSql({ from: 'n.d::date', to: '(n.d::date + 1)', statuses: '$4', exclude: 'NULL' })})::int AS available
       FROM generate_series($1::date, $2::date - 1, interval '1 day') n(d)
      CROSS JOIN rooms r
      WHERE r.status = 'active' AND r.room_type_id = ANY($3)
      GROUP BY r.room_type_id, n.d
      ORDER BY r.room_type_id, n.d`,
    [from, to, roomTypeIds, BLOCKING_BOOKING_STATUSES],
  );
  const map = new Map(roomTypeIds.map((id) => [id, []]));
  for (const r of rows) map.get(r.room_type_id).push({ date: r.date, available: r.available });
  return map;
}

/**
 * Khóa tư vấn theo hạng phòng đến hết giao dịch: các giao dịch lấy phòng hoặc chốt đơn cùng hạng phải xếp hàng.
 * Khóa theo thứ tự id để hai giao dịch nhiều hạng không khóa chéo nhau.
 */
async function lockRoomTypes(client, roomTypeIds) {
  for (const id of [...new Set(roomTypeIds)].sort((a, b) => a - b)) {
    await client.query('SELECT pg_advisory_xact_lock(1003, $1)', [id]);
  }
}

/**
 * Chọn `count` phòng vật lý trống của một hạng để giữ (dùng trong giao dịch tạo/thêm giỏ).
 * Khóa tư vấn theo hạng phòng (pg_advisory_xact_lock) bắt các giao dịch cùng hạng xếp hàng,
 * nên hai khách bấm cùng lúc không thể nhận cùng một phòng (BR10, FR03.05); khóa tự nhả khi
 * COMMIT/ROLLBACK. Ưu tiên phòng tầng thấp, số phòng nhỏ để phân bổ ổn định.
 * Trả mảng id phòng; ít hơn `count` nghĩa là không đủ phòng.
 */
async function pickAvailableRooms(client, roomTypeId, checkIn, checkOut, count, { excludeBookingId = null } = {}) {
  await lockRoomTypes(client, [roomTypeId]);
  const { rows } = await client.query(
    `SELECT r.id FROM rooms r
      WHERE r.status = 'active' AND r.room_type_id = $3
        AND ${freeRoomSql({ from: '$1', to: '$2', statuses: '$4', exclude: '$5' })}
      ORDER BY r.floor NULLS LAST, r.room_number
      LIMIT $6`,
    [checkIn, checkOut, roomTypeId, BLOCKING_BOOKING_STATUSES, excludeBookingId, count],
  );
  const ids = rows.map((r) => r.id);
  // MB01-101: khóa giữ quá hạn chưa được dọn vẫn chiếm chỗ trong ràng buộc room_locks_no_overlap, nên xóa trước
  if (ids.length) {
    await client.query(
      `DELETE FROM room_locks
        WHERE lock_type = 'hold' AND expires_at <= now() AND room_id = ANY($1) AND start_date < $3 AND end_date > $2`,
      [ids, checkIn, checkOut],
    );
  }
  return ids;
}

module.exports = { countAvailableRooms, nightlyAvailability, pickAvailableRooms, lockRoomTypes, BLOCKING_BOOKING_STATUSES };
