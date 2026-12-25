const db = require('../../db');

const { countAvailableRooms, BLOCKING_BOOKING_STATUSES } = require('../availability/availability.repository');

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

module.exports = { findRoomTypes, countAvailableRooms, findAmenities, priceRange, BLOCKING_BOOKING_STATUSES };
