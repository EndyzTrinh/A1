const db = require('../src/db');
const config = require('../src/config');
const { signAccessToken } = require('../src/middlewares/auth');
const { addDays, todayIn, weekday } = require('../src/utils/dates');

const today = () => todayIn(config.timezone);

/** Ngày thứ Hai đầu tiên sau `offset` ngày, để test giá cuối tuần ổn định. */
function nextMonday(offset = 20) {
  let d = addDays(today(), offset);
  while (weekday(d) !== 1) d = addDays(d, 1);
  return d;
}

async function tokenFor(email) {
  const { rows } = await db.query(
    'SELECT u.id, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = $1', [email],
  );
  return `Bearer ${signAccessToken(rows[0])}`;
}

async function roomIds(slug) {
  const { rows } = await db.query(
    'SELECT r.id FROM rooms r JOIN room_types t ON t.id = r.room_type_id WHERE t.slug = $1 ORDER BY r.id', [slug],
  );
  return rows.map((r) => r.id);
}

/** % mùa giá của một đêm theo lịch mùa seed (BR30); 0 nếu chưa có lịch. */
async function seasonPct(date) {
  const { rows } = await db.query(
    'SELECT s.adjust_pct FROM season_periods p JOIN seasons s ON s.id = p.season_id WHERE $1::date BETWEEN p.start_date AND p.end_date',
    [date],
  );
  return rows[0] ? Number(rows[0].adjust_pct) : 0;
}

/** Giá một đêm ngày thường (thứ Hai – thứ Năm) của giá cơ bản theo mùa. */
async function weekdayPrice(basePrice, date) {
  return Math.round(basePrice * (1 + (await seasonPct(date)) / 100));
}

async function clearBookings() {
  await db.query('DELETE FROM transactions; DELETE FROM payments; DELETE FROM booking_addons; DELETE FROM booking_details; DELETE FROM room_locks; DELETE FROM bookings;');
}

module.exports = { db, today, nextMonday, tokenFor, roomIds, clearBookings, addDays, seasonPct, weekdayPrice };
