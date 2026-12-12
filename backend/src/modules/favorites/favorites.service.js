const db = require('../../db');
const { badRequest, notFound } = require('../../utils/httpError');

// MB01-43: Danh sách hạng phòng yêu thích (FR09.04). Mỗi khách lưu tối đa 50 hạng.
const MAX_FAVORITES = 50;

function parseRoomTypeId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Mã hạng phòng không hợp lệ', { field: 'roomTypeId' });
  return id;
}

async function list(userId) {
  const { rows } = await db.query(
    `SELECT t.id, t.slug, t.name_vi, t.short_description, t.area_m2, t.max_adults, t.max_children,
            t.base_price, t.images, f.created_at
       FROM favorites f JOIN room_types t ON t.id = f.room_type_id
      WHERE f.user_id = $1 AND t.is_visible
      ORDER BY f.created_at DESC`,
    [userId],
  );
  return rows.map((r) => ({
    roomTypeId: r.id,
    slug: r.slug,
    name: r.name_vi,
    shortDescription: r.short_description,
    areaM2: Number(r.area_m2),
    capacity: { adults: r.max_adults, children: r.max_children },
    priceFrom: r.base_price,
    coverImage: r.images?.[0] || null,
    savedAt: r.created_at,
  }));
}

/** Lưu yêu thích, idempotent: lưu lại hạng đã có không báo lỗi. */
async function add(userId, roomTypeId) {
  const type = await db.query('SELECT id FROM room_types WHERE id = $1 AND is_visible', [roomTypeId]);
  if (!type.rows[0]) throw notFound('Không tìm thấy hạng phòng');
  const { rows } = await db.query('SELECT count(*)::int AS n FROM favorites WHERE user_id = $1', [userId]);
  if (rows[0].n >= MAX_FAVORITES) {
    const exists = await db.query('SELECT 1 FROM favorites WHERE user_id = $1 AND room_type_id = $2', [userId, roomTypeId]);
    if (!exists.rows[0]) throw badRequest(`Chỉ lưu được tối đa ${MAX_FAVORITES} hạng phòng yêu thích`);
  }
  await db.query(
    'INSERT INTO favorites (user_id, room_type_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [userId, roomTypeId],
  );
}

async function remove(userId, roomTypeId) {
  await db.query('DELETE FROM favorites WHERE user_id = $1 AND room_type_id = $2', [userId, roomTypeId]);
}

module.exports = { list, add, remove, parseRoomTypeId, MAX_FAVORITES };
