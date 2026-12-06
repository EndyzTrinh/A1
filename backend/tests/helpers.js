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

async function clearBookings() {
  await db.query('DELETE FROM booking_details; DELETE FROM bookings; DELETE FROM room_locks;');
}

module.exports = { db, today, nextMonday, tokenFor, roomIds, clearBookings, addDays };
