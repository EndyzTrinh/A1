const db = require('../../db');

const BLOCKING_BOOKING_STATUSES = ['holding', 'pending_payment', 'confirmed', 'checked_in'];

/**
 * Lấy các hạng phòng đang hiển thị, áp bộ lọc thuộc tính ở tầng SQL.
 * Mọi giá trị đi qua tham số $n (chống SQL Injection, PF02.4).
 */
async function findRoomTypes({ filters = {}, slug } = {}) {
  const where = ['rt.is_visible = TRUE'];
  const params = [];
  const p = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (slug) where.push(`rt.slug = ${p(slug)}`);
  if (filters.views?.length) where.push(`rt.view_type = ANY(${p(filters.views)})`);
  if (filters.beds?.length) where.push(`rt.bed_type = ANY(${p(filters.beds)})`);
  if (filters.balcony !== undefined) where.push(`rt.has_balcony = ${p(filters.balcony)}`);
  if (filters.bathtub === true) where.push('rt.bathtub_type IS NOT NULL');
  else if (filters.bathtub === false) where.push('rt.bathtub_type IS NULL');
  else if (typeof filters.bathtub === 'string') where.push(`rt.bathtub_type = ${p(filters.bathtub)}`);
  if (filters.minArea !== undefined) where.push(`rt.area_m2 >= ${p(filters.minArea)}`);
  if (filters.amenities?.length) {
    // Hạng phòng phải có ĐỦ mọi tiện nghi được chọn
    where.push(`(SELECT COUNT(*) FROM room_type_amenities x JOIN amenities a ON a.id = x.amenity_id
                 WHERE x.room_type_id = rt.id AND a.code = ANY(${p(filters.amenities)})) = ${p(filters.amenities.length)}`);
  }

  const { rows } = await db.query(
    `SELECT rt.*,
            COALESCE((SELECT json_agg(json_build_object('code', a.code, 'name', a.name_vi, 'nameEn', a.name_en, 'icon', a.icon)
                                      ORDER BY a.sort_order)
                      FROM room_type_amenities x JOIN amenities a ON a.id = x.amenity_id
                      WHERE x.room_type_id = rt.id), '[]') AS amenities,
            (SELECT COUNT(*)::int FROM rooms r WHERE r.room_type_id = rt.id AND r.status = 'active') AS total_rooms
       FROM room_types rt
      WHERE ${where.join(' AND ')}
      ORDER BY rt.sort_order, rt.id`,
    params,
  );
  return rows;
}

/**
 * Điều kiện SQL "phòng r còn trống cho [$1, $2)": không có khóa giữ còn hạn / khóa bảo trì, không thuộc đơn
 * đang chiếm phòng. Đơn đang giữ đã quá hạn 10 phút (BR09) không còn tính, kể cả khi chưa được dọn.
 * `statusParam` là số thứ tự tham số chứa BLOCKING_BOOKING_STATUSES. Dùng chung cho đếm phòng và giữ phòng.
 */
const freeRoomCondition = (statusParam) => `NOT EXISTS (
              SELECT 1 FROM room_locks l
               WHERE l.room_id = r.id
                 AND l.start_date < $2 AND l.end_date > $1
                 AND (l.lock_type = 'maintenance' OR l.expires_at > now()))
        AND NOT EXISTS (
              SELECT 1 FROM booking_details d JOIN bookings b ON b.id = d.booking_id
               WHERE d.room_id = r.id
                 AND b.status = ANY($${statusParam})
                 AND (b.status <> 'holding' OR b.hold_expires_at IS NULL OR b.hold_expires_at > now())
                 AND b.check_in < $2 AND b.check_out > $1)`;

/**
 * Số phòng còn trống của từng hạng cho MỌI đêm trong [checkIn, checkOut) (BR10):
 * phòng đang hoạt động, không có khóa giữ còn hạn / khóa bảo trì, không thuộc đơn
 * đang giữ, chờ thanh toán, đã xác nhận, đã nhận phòng giao với khoảng ngày.
 */
async function countAvailableRooms(checkIn, checkOut, roomTypeIds) {
  if (!roomTypeIds.length) return new Map();
  const { rows } = await db.query(
    `SELECT r.room_type_id, COUNT(*)::int AS available
       FROM rooms r
      WHERE r.status = 'active'
        AND r.room_type_id = ANY($3)
        AND ${freeRoomCondition(4)}
      GROUP BY r.room_type_id`,
    [checkIn, checkOut, roomTypeIds, BLOCKING_BOOKING_STATUSES],
  );
  return new Map(rows.map((r) => [r.room_type_id, r.available]));
}

async function findAmenities() {
  const { rows } = await db.query(
    'SELECT code, name_vi AS name, name_en AS "nameEn", icon FROM amenities ORDER BY sort_order, id',
  );
  return rows;
}

async function priceRange() {
  const { rows } = await db.query(
    'SELECT MIN(base_price)::int AS min, MAX(base_price)::int AS max FROM room_types WHERE is_visible = TRUE',
  );
  return rows[0];
}

module.exports = { findRoomTypes, countAvailableRooms, findAmenities, priceRange, freeRoomCondition, BLOCKING_BOOKING_STATUSES };
