const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, roomIds, clearBookings, addDays } = require('../helpers');
const { pickAvailableRooms } = require('../../src/modules/availability/availability.repository');

afterEach(clearBookings);
afterAll(() => db.pool.end());

const MON = nextMonday(30);
const THU = addDays(MON, 3);
const SLUG = 'saigon-signature-balcony'; // 5 phòng

let seq = 0;
async function addBooking(status, roomId, checkIn, checkOut, extra = {}) {
  seq += 1;
  const cols = { code: `T103-${seq}`, check_in: checkIn, check_out: checkOut, status, ...extra };
  const keys = Object.keys(cols);
  const { rows } = await db.query(
    `INSERT INTO bookings (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(cols),
  );
  await db.query(
    'INSERT INTO booking_details (booking_id, room_type_id, room_id) SELECT $1, room_type_id, id FROM rooms WHERE id = $2',
    [rows[0].id, roomId],
  );
  return rows[0].id;
}

async function addLock(roomId, start, end, type, expiresAt = null) {
  await db.query(
    `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [roomId, start, end, type, expiresAt],
  );
}

const check = (q) => request(app).get(`/api/availability?${q}`);

describe('MB01-103 – GET /api/availability', () => {
  test('đủ phòng: trả số phòng trống và available = true', async () => {
    const res = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}`).expect(200);
    expect(res.body.data).toEqual([
      expect.objectContaining({ slug: SLUG, totalRooms: 5, availableRooms: 5, roomsRequested: 1, available: true }),
    ]);
  });

  test('không truyền roomType: trả đủ 10 hạng', async () => {
    const res = await check(`checkin=${MON}&checkout=${THU}`).expect(200);
    expect(res.body.data).toHaveLength(10);
  });

  test('phòng bận chỉ 1 đêm giữa kỳ vẫn bị trừ (phải trống MỌI đêm)', async () => {
    const [r1, r2] = await roomIds(SLUG);
    await addBooking('confirmed', r1, addDays(MON, 1), addDays(MON, 2));
    await addLock(r2, addDays(MON, 2), addDays(MON, 5), 'maintenance');
    const res = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}&rooms=3`).expect(200);
    expect(res.body.data[0]).toMatchObject({ availableRooms: 3, available: true });
    const four = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}&rooms=3&adults=2`).expect(200);
    expect(four.body.data[0].availableRooms).toBe(3);
  });

  test('ngày trả của đơn trước = ngày nhận của đơn sau thì không giao nhau', async () => {
    const [r1] = await roomIds(SLUG);
    await addBooking('confirmed', r1, addDays(MON, -3), MON);
    await addBooking('checked_in', r1, THU, addDays(THU, 2));
    const res = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}`).expect(200);
    expect(res.body.data[0].availableRooms).toBe(5);
  });

  test('giỏ holding và khóa giữ đã hết hạn được coi là trống ngay, không chờ job (TB11)', async () => {
    const [r1, r2, r3, r4] = await roomIds(SLUG);
    const past = new Date(Date.now() - 60 * 1000);
    const future = new Date(Date.now() + 5 * 60 * 1000);
    await addBooking('holding', r1, MON, THU, { hold_expires_at: past }); // hết hạn -> trống
    await addBooking('holding', r2, MON, THU, { hold_expires_at: future }); // còn hạn -> bận
    await addLock(r3, MON, THU, 'hold', past); // hết hạn -> trống
    await addLock(r4, MON, THU, 'hold', future); // còn hạn -> bận
    await addBooking('expired', r1, addDays(MON, 1), THU);
    await addBooking('cancelled', r3, addDays(MON, 1), THU);
    const res = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}`).expect(200);
    expect(res.body.data[0].availableRooms).toBe(3);
  });

  test('phòng ngừng hoạt động không được tính', async () => {
    const [r1] = await roomIds(SLUG);
    await db.query("UPDATE rooms SET status = 'inactive' WHERE id = $1", [r1]);
    try {
      const res = await check(`checkin=${MON}&checkout=${THU}&roomType=${SLUG}`).expect(200);
      expect(res.body.data[0]).toMatchObject({ totalRooms: 4, availableRooms: 4 });
    } finally {
      await db.query("UPDATE rooms SET status = 'active' WHERE id = $1", [r1]);
    }
  });

  test('số khách chia theo số phòng để kiểm tra sức chứa (BR07)', async () => {
    const res = await check(`checkin=${MON}&checkout=${THU}&roomType=family-two-double,${SLUG}&adults=6&rooms=2`)
      .expect(200);
    const bySlug = Object.fromEntries(res.body.data.map((d) => [d.slug, d.fitsGuests]));
    expect(bySlug).toEqual({ 'family-two-double': true, [SLUG]: false });
  });

  test.each([
    ['', 400],
    [`checkin=${MON}`, 400],
    [`checkin=${THU}&checkout=${MON}`, 400],
    [`checkin=${MON}&checkout=${THU}&rooms=4`, 400],
    [`checkin=${MON}&checkout=${THU}&rooms=0`, 400],
    [`checkin=${MON}&checkout=${THU}&roomType=khong-co`, 404],
  ])('tham số sai "%s" -> %i', async (q, status) => {
    await check(q).expect(status);
  });
});

describe('MB01-103 – GET /api/room-types/:slug/calendar', () => {
  test('số phòng trống từng đêm, đêm hết phòng đánh dấu soldOut', async () => {
    const ids = await roomIds('moc-lam-suite'); // 3 phòng
    for (const id of ids) await addBooking('confirmed', id, addDays(MON, 1), addDays(MON, 2));
    await addLock(ids[0], addDays(MON, 2), addDays(MON, 3), 'maintenance');
    const res = await request(app).get(`/api/room-types/moc-lam-suite/calendar?from=${MON}&to=${THU}`).expect(200);
    expect(res.body.data.nights).toEqual([
      expect.objectContaining({ date: MON, available: 3, soldOut: false }),
      expect.objectContaining({ date: addDays(MON, 1), available: 0, soldOut: true }),
      expect.objectContaining({ date: addDays(MON, 2), available: 2, soldOut: false }),
    ]);
  });

  test('mặc định 31 ngày; quá 62 ngày bị từ chối; slug sai 404', async () => {
    const res = await request(app).get('/api/room-types/moc-lam-suite/calendar').expect(200);
    expect(res.body.data.nights).toHaveLength(31);
    await request(app).get(`/api/room-types/moc-lam-suite/calendar?from=${MON}&to=${addDays(MON, 63)}`).expect(400);
    await request(app).get('/api/room-types/khong-co/calendar').expect(404);
  });
});

describe('MB01-103 – chọn phòng để giữ khi nhiều người đặt cùng lúc', () => {
  test('10 giao dịch đồng thời giành 5 phòng: mỗi phòng chỉ được giao một lần', async () => {
    const { rows } = await db.query('SELECT id FROM room_types WHERE slug = $1', [SLUG]);
    const typeId = rows[0].id;
    const attempt = () =>
      db.withTransaction(async (client) => {
        const [roomId] = await pickAvailableRooms(client, typeId, MON, THU, 1);
        if (!roomId) return null;
        await client.query(
          `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at)
           VALUES ($1, $2, $3, 'hold', now() + interval '10 minutes')`,
          [roomId, MON, THU],
        );
        return roomId;
      });
    const got = await Promise.all(Array.from({ length: 10 }, attempt));
    const won = got.filter(Boolean);
    expect(won).toHaveLength(5);
    expect(new Set(won).size).toBe(5);
  });
});
