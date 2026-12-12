const db = require('../../db');
const { notFound, conflict, badRequest } = require('../../utils/httpError');

// MB01-42: Quản trị bảng giá theo mùa, lịch mùa, gói giá, dịch vụ thêm (màn hình A07, FR06.02–FR06.04).
// Giá đêm = giá cơ bản × (1 + % mùa) × (1 + phụ thu cuối tuần nếu đêm thứ Sáu, thứ Bảy) (BR11).

const round = (n) => Math.round(n);

function mapSeason(r) {
  return { id: r.id, code: r.code, name: r.name_vi, adjustPct: Number(r.adjust_pct), color: r.color };
}

function mapRatePlan(r) {
  return {
    id: r.id, code: r.code, name: r.name_vi, nameEn: r.name_en, description: r.description,
    adjustType: r.adjust_type, adjustValue: Number(r.adjust_value), refundable: r.refundable,
    freeCancelHours: r.free_cancel_hours, includesBreakfast: r.includes_breakfast,
    allowPayAtHotel: r.allow_pay_at_hotel, isActive: r.is_active, sortOrder: r.sort_order,
    roomTypeIds: r.room_type_ids || [],
  };
}

function mapAddon(r) {
  return {
    id: r.id, code: r.code, name: r.name_vi, nameEn: r.name_en, description: r.description,
    price: r.price, unit: r.unit, maxQuantity: r.max_quantity, limitScope: r.limit_scope,
    priceOnRequest: r.price_on_request, requiresConfirmation: r.requires_confirmation,
    isActive: r.is_active, sortOrder: r.sort_order,
  };
}

// ---------- Lưới giá hạng × tháng (A07) ----------

/**
 * Mỗi tháng lấy mùa chiếm nhiều ngày nhất làm mùa hiển thị (như lưới Figma A07);
 * `mixed` = tháng có nhiều mùa, `uncovered` = số ngày chưa có lịch mùa (tính theo giá cơ bản).
 */
async function rateGrid(year) {
  const [types, seasons, days] = await Promise.all([
    db.query(`SELECT id, slug, name_vi, base_price, weekend_surcharge_pct FROM room_types ORDER BY sort_order, id`),
    db.query('SELECT * FROM seasons ORDER BY adjust_pct, id'),
    db.query(
      `SELECT extract(month FROM d)::int AS month, s.code, count(*)::int AS days
         FROM generate_series(make_date($1, 1, 1), make_date($1, 12, 31), interval '1 day') d
         LEFT JOIN season_periods p ON d::date BETWEEN p.start_date AND p.end_date
         LEFT JOIN seasons s ON s.id = p.season_id
        GROUP BY 1, 2 ORDER BY 1, 3 DESC, 2`,
      [year],
    ),
  ]);
  const seasonByCode = Object.fromEntries(seasons.rows.map((s) => [s.code, mapSeason(s)]));
  const months = Array.from({ length: 12 }, (_, i) => {
    const rows = days.rows.filter((r) => r.month === i + 1);
    const covered = rows.filter((r) => r.code);
    const main = covered[0] ? seasonByCode[covered[0].code] : null;
    return {
      month: i + 1,
      season: main ? main.code : null,
      adjustPct: main ? main.adjustPct : 0,
      mixed: covered.length > 1,
      uncovered: rows.filter((r) => !r.code).reduce((s, r) => s + r.days, 0),
      seasonDays: Object.fromEntries(covered.map((r) => [r.code, r.days])),
    };
  });
  const roomTypes = types.rows.map((t) => {
    const weekend = Number(t.weekend_surcharge_pct);
    return {
      id: t.id, slug: t.slug, name: t.name_vi, basePrice: t.base_price, weekendSurchargePct: weekend,
      months: months.map((m) => {
        const weekday = round(t.base_price * (1 + m.adjustPct / 100));
        return { month: m.month, season: m.season, weekday, weekend: round(weekday * (1 + weekend / 100)) };
      }),
    };
  });
  return { year, seasons: seasons.rows.map(mapSeason), months, roomTypes };
}

// ---------- Mùa giá và lịch mùa ----------

async function listSeasons() {
  const [seasons, periods] = await Promise.all([
    db.query('SELECT * FROM seasons ORDER BY adjust_pct, id'),
    db.query(`SELECT p.id, s.code AS season_code, to_char(p.start_date, 'YYYY-MM-DD') AS start_date,
                     to_char(p.end_date, 'YYYY-MM-DD') AS end_date, p.note
                FROM season_periods p JOIN seasons s ON s.id = p.season_id ORDER BY p.start_date`),
  ]);
  const list = periods.rows.map((p) => ({ id: p.id, seasonCode: p.season_code, startDate: p.start_date, endDate: p.end_date, note: p.note }));
  return { seasons: seasons.rows.map(mapSeason), periods: list, gaps: findGaps(list) };
}

/** Khoảng ngày bị bỏ trống giữa các khoảng mùa (những ngày đó tính theo giá cơ bản). */
function findGaps(periods) {
  const gaps = [];
  for (let i = 1; i < periods.length; i += 1) {
    const prevEnd = new Date(`${periods[i - 1].endDate}T00:00:00Z`);
    const next = new Date(prevEnd.getTime() + 86400000).toISOString().slice(0, 10);
    if (next < periods[i].startDate) {
      const end = new Date(new Date(`${periods[i].startDate}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
      gaps.push({ from: next, to: end });
    }
  }
  return gaps;
}

async function getSeason(id) {
  const { rows } = await db.query('SELECT * FROM seasons WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Không tìm thấy mùa giá');
  return mapSeason(rows[0]);
}

async function updateSeason(id, input) {
  await getSeason(id);
  const { rows } = await db.query(
    `UPDATE seasons SET name_vi = COALESCE($2, name_vi), adjust_pct = COALESCE($3, adjust_pct), color = COALESCE($4, color)
      WHERE id = $1 RETURNING *`,
    [id, input.name ?? null, input.adjustPct ?? null, input.color ?? null],
  );
  return mapSeason(rows[0]);
}

/** Thay toàn bộ lịch mùa trong một giao dịch; lỗi chồng lấn từ ràng buộc EXCLUDE trả 409. */
async function replacePeriods(periods, userId) {
  const { rows: seasons } = await db.query('SELECT id, code FROM seasons');
  const idByCode = Object.fromEntries(seasons.map((s) => [s.code, s.id]));
  periods.forEach((p, i) => {
    if (!idByCode[p.seasonCode]) throw badRequest(`Mùa "${p.seasonCode}" không tồn tại`, { field: `periods[${i}]` });
  });
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM season_periods');
    for (const p of periods) {
      await client.query(
        'INSERT INTO season_periods (season_id, start_date, end_date, note, updated_by) VALUES ($1, $2, $3, $4, $5)',
        [idByCode[p.seasonCode], p.startDate, p.endDate, p.note, userId],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23P01') throw conflict('Các khoảng ngày của lịch mùa bị chồng lấn', 'SEASON_OVERLAP');
    throw err;
  } finally {
    client.release();
  }
  return listSeasons();
}

// ---------- Gói giá ----------

const RATE_PLAN_SQL = `
  SELECT p.*, COALESCE(array_agg(rt.room_type_id ORDER BY rt.room_type_id) FILTER (WHERE rt.room_type_id IS NOT NULL), '{}') AS room_type_ids
    FROM rate_plans p LEFT JOIN rate_plan_room_types rt ON rt.rate_plan_id = p.id`;

async function listRatePlans() {
  const { rows } = await db.query(`${RATE_PLAN_SQL} GROUP BY p.id ORDER BY p.sort_order, p.id`);
  return rows.map(mapRatePlan);
}

async function getRatePlan(id) {
  const { rows } = await db.query(`${RATE_PLAN_SQL} WHERE p.id = $1 GROUP BY p.id`, [id]);
  if (!rows[0]) throw notFound('Không tìm thấy gói giá');
  return rows[0];
}

async function setRatePlanRoomTypes(client, planId, roomTypeIds) {
  const { rows } = await client.query('SELECT id FROM room_types WHERE id = ANY($1::int[])', [roomTypeIds]);
  if (rows.length !== roomTypeIds.length) throw badRequest('Có mã hạng phòng không tồn tại', { field: 'roomTypeIds' });
  await client.query('DELETE FROM rate_plan_room_types WHERE rate_plan_id = $1', [planId]);
  await client.query(
    'INSERT INTO rate_plan_room_types (rate_plan_id, room_type_id) SELECT $1, unnest($2::int[])',
    [planId, roomTypeIds],
  );
}

const PLAN_COLUMNS = {
  name: 'name_vi', nameEn: 'name_en', description: 'description', adjustType: 'adjust_type', adjustValue: 'adjust_value',
  refundable: 'refundable', freeCancelHours: 'free_cancel_hours', includesBreakfast: 'includes_breakfast',
  allowPayAtHotel: 'allow_pay_at_hotel', isActive: 'is_active',
};

async function saveRatePlan(id, input, check) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    let planId = id;
    if (!planId) {
      const dup = await client.query('SELECT 1 FROM rate_plans WHERE code = $1', [input.code]);
      if (dup.rows[0]) throw conflict('Mã gói giá đã tồn tại', 'DUPLICATE_CODE');
      const { rows } = await client.query(
        `INSERT INTO rate_plans (code, name_vi, name_en, adjust_type, adjust_value, sort_order)
         VALUES ($1, $2, $2, $3, $4, (SELECT COALESCE(max(sort_order), 0) + 1 FROM rate_plans)) RETURNING id`,
        [input.code, input.name, input.adjustType, input.adjustValue],
      );
      planId = rows[0].id;
    }
    const sets = [];
    const values = [planId];
    for (const [key, col] of Object.entries(PLAN_COLUMNS)) {
      if (input[key] !== undefined) {
        values.push(input[key]);
        sets.push(`${col} = $${values.length}`);
      }
    }
    if (sets.length) await client.query(`UPDATE rate_plans SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, values);
    if (input.roomTypeIds) await setRatePlanRoomTypes(client, planId, input.roomTypeIds);
    const { rows } = await client.query(`${RATE_PLAN_SQL} WHERE p.id = $1 GROUP BY p.id`, [planId]);
    check(rows[0]);
    await client.query('COMMIT');
    return mapRatePlan(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ---------- Dịch vụ thêm ----------

const ADDON_COLUMNS = {
  name: 'name_vi', nameEn: 'name_en', description: 'description', price: 'price', unit: 'unit',
  maxQuantity: 'max_quantity', limitScope: 'limit_scope', priceOnRequest: 'price_on_request',
  requiresConfirmation: 'requires_confirmation', isActive: 'is_active',
};

async function listAddons() {
  const { rows } = await db.query('SELECT * FROM addons ORDER BY sort_order, id');
  return rows.map(mapAddon);
}

async function getAddon(id) {
  const { rows } = await db.query('SELECT * FROM addons WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Không tìm thấy dịch vụ thêm');
  return mapAddon(rows[0]);
}

async function createAddon(input) {
  const dup = await db.query('SELECT 1 FROM addons WHERE code = $1', [input.code]);
  if (dup.rows[0]) throw conflict('Mã dịch vụ đã tồn tại', 'DUPLICATE_CODE');
  const { rows } = await db.query(
    `INSERT INTO addons (code, name_vi, name_en, price, unit, sort_order)
     VALUES ($1, $2, $2, $3, $4, (SELECT COALESCE(max(sort_order), 0) + 1 FROM addons)) RETURNING id`,
    [input.code, input.name, input.price, input.unit],
  );
  return updateAddon(rows[0].id, { ...input, code: undefined });
}

async function updateAddon(id, input) {
  await getAddon(id);
  const sets = [];
  const values = [id];
  for (const [key, col] of Object.entries(ADDON_COLUMNS)) {
    if (input[key] !== undefined) {
      values.push(input[key]);
      sets.push(`${col} = $${values.length}`);
    }
  }
  if (sets.length) await db.query(`UPDATE addons SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, values);
  return getAddon(id);
}

module.exports = {
  rateGrid, listSeasons, getSeason, updateSeason, replacePeriods, findGaps,
  listRatePlans, getRatePlan, saveRatePlan, mapRatePlan,
  listAddons, getAddon, createAddon, updateAddon,
};
