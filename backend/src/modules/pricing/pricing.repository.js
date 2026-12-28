const db = require('../../db');

// MB01-104: nạp dữ liệu giá từ CSDL (migration 002, seed PR #10) cho utils/pricing.js.

/**
 * Lịch giá cho các đêm trong [from, to): mùa của từng đêm (season_periods, BR30) và giá ghi đè
 * theo hạng × đêm (seasonal_rates). Trả { seasons: Map<date, {code, adjustPct}>,
 * overridesFor(roomTypeId): Map<date, price> }. Đêm chưa có lịch mùa tính theo giá cơ bản.
 */
async function loadCalendar(from, to, roomTypeIds, client = db) {
  const [seasonRows, overrideRows] = await Promise.all([
    client.query(
      `SELECT to_char(n.d, 'YYYY-MM-DD') AS date, s.code, s.adjust_pct
         FROM generate_series($1::date, $2::date - 1, interval '1 day') n(d)
         JOIN season_periods p ON n.d::date BETWEEN p.start_date AND p.end_date
         JOIN seasons s ON s.id = p.season_id`,
      [from, to],
    ),
    client.query(
      `SELECT room_type_id, to_char(stay_date, 'YYYY-MM-DD') AS date, price
         FROM seasonal_rates
        WHERE room_type_id = ANY($3) AND stay_date >= $1 AND stay_date < $2`,
      [from, to, roomTypeIds],
    ),
  ]);
  const seasons = new Map(seasonRows.rows.map((r) => [r.date, { code: r.code, adjustPct: Number(r.adjust_pct) }]));
  const overrides = new Map();
  for (const r of overrideRows.rows) {
    if (!overrides.has(r.room_type_id)) overrides.set(r.room_type_id, new Map());
    overrides.get(r.room_type_id).set(r.date, r.price);
  }
  return {
    seasons,
    forRoomType: (roomTypeId) => ({ seasons, overrides: overrides.get(roomTypeId) || new Map() }),
  };
}

/** Tham số tính tiền và giữ phòng trong bảng settings (BR09, BR13, MB01-106); thiếu thì dùng mặc định SRS 1.1. */
const SETTING_DEFAULTS = { VAT_PCT: 10, SERVICE_FEE_PCT: 5, HOLD_MINUTES: 10, MAX_ROOMS_PER_BOOKING: 3, MAX_CARTS_PER_GUEST: 2 };

async function loadSettings(client = db) {
  const { rows } = await client.query('SELECT key, value FROM settings WHERE key = ANY($1)', [Object.keys(SETTING_DEFAULTS)]);
  const found = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return { ...SETTING_DEFAULTS, ...found };
}

/** Gói giá đang bật kèm danh sách hạng phòng được áp. */
async function findRatePlans({ codes, roomTypeId } = {}, client = db) {
  const params = [];
  const where = ['p.is_active = TRUE'];
  if (codes) {
    params.push(codes);
    where.push(`p.code = ANY($${params.length})`);
  }
  if (roomTypeId) {
    params.push(roomTypeId);
    where.push(`EXISTS (SELECT 1 FROM rate_plan_room_types x WHERE x.rate_plan_id = p.id AND x.room_type_id = $${params.length})`);
  }
  const { rows } = await client.query(
    `SELECT p.*, COALESCE((SELECT array_agg(x.room_type_id ORDER BY x.room_type_id)
                             FROM rate_plan_room_types x WHERE x.rate_plan_id = p.id), '{}') AS room_type_ids
       FROM rate_plans p
      WHERE ${where.join(' AND ')}
      ORDER BY p.sort_order, p.id`,
    params,
  );
  return rows;
}

/** Dịch vụ thêm đang bật; truyền codes để lọc. */
async function findAddons(codes, client = db) {
  const { rows } = codes
    ? await client.query('SELECT * FROM addons WHERE is_active = TRUE AND code = ANY($1) ORDER BY sort_order, id', [codes])
    : await client.query('SELECT * FROM addons WHERE is_active = TRUE ORDER BY sort_order, id');
  return rows;
}

async function findRoomTypesBySlug(slugs, client = db) {
  const { rows } = await client.query(
    'SELECT * FROM room_types WHERE is_visible = TRUE AND slug = ANY($1)',
    [slugs],
  );
  return rows;
}

module.exports = { loadCalendar, loadSettings, findRatePlans, findAddons, findRoomTypesBySlug, SETTING_DEFAULTS };
