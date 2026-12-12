const request = require('supertest');
const app = require('../../src/app');
const { db, today, nextMonday, roomIds, tokenFor, clearBookings, addDays } = require('../helpers');

// MB01-101: khóa giữ phòng tạm thời 10 phút (BR09, BR10).
const IN = nextMonday(40);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';
const TWIN = 'saigon-balcony-twin';

afterEach(clearBookings);
afterAll(() => db.pool.end());

const body = (extra = {}) => ({ checkin: IN, checkout: OUT, adults: 2, rooms: [{ roomType: DOUBLE, quantity: 1 }], ...extra });
const hold = (extra) => request(app).post('/api/booking-holds').send(body(extra));
const available = async (slug = DOUBLE) =>
  (await request(app).get(`/api/room-types/${slug}?checkin=${IN}&checkout=${OUT}`).expect(200)).body.data.availability.availableRooms;

describe('POST /api/booking-holds', () => {
  test('giữ phòng 10 phút: trả mã đơn, holdToken, hạn giữ; số phòng trống giảm', async () => {
    const before = await available();
    const started = Date.now();
    const res = await hold().expect(201);
    expect(res.body.data).toMatchObject({
      checkIn: IN,
      checkOut: OUT,
      nights: 2,
      rooms: [{ roomType: DOUBLE, quantity: 1 }],
    });
    expect(res.body.data.code).toMatch(/^ML-\d{4}-\d{4,}$/);
    expect(res.body.data.holdToken).toMatch(/^[a-f0-9]{64}$/);
    const minutes = (new Date(res.body.data.expiresAt).getTime() - started) / 60000;
    expect(minutes).toBeGreaterThan(9.8);
    expect(minutes).toBeLessThan(10.2);
    expect(await available()).toBe(before - 1);
  });

  test('lưu đơn trạng thái holding, mỗi phòng một dòng chi tiết và một khóa gắn với đơn', async () => {
    const res = await hold({
      adults: 3,
      children: 1,
      rooms: [
        { roomType: DOUBLE, quantity: 1 },
        { roomType: TWIN, quantity: 1 },
      ],
    }).expect(201);
    const booking = (await db.query('SELECT * FROM bookings WHERE code = $1', [res.body.data.code])).rows[0];
    expect(booking).toMatchObject({ status: 'holding', adults: 3, children: 1, user_id: null });
    const details = (await db.query('SELECT room_id, adults, children FROM booking_details WHERE booking_id = $1', [booking.id])).rows;
    expect(details).toHaveLength(2);
    expect(details.reduce((s, d) => s + d.adults, 0)).toBe(3);
    expect(details.reduce((s, d) => s + d.children, 0)).toBe(1);
    const locks = (await db.query("SELECT room_id FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [booking.id])).rows;
    expect(locks.map((l) => l.room_id).sort()).toEqual(details.map((d) => d.room_id).sort());
  });

  test('khách đã đăng nhập thì đơn gắn với tài khoản; token sai thì 401', async () => {
    const res = await hold()
      .set('Authorization', await tokenFor('khach@moclam.local'))
      .expect(201);
    const { rows } = await db.query('SELECT u.email FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.code = $1', [
      res.body.data.code,
    ]);
    expect(rows[0].email).toBe('khach@moclam.local');
    await hold().set('Authorization', 'Bearer sai').expect(401);
  });

  test('hết phòng thì 409 và không giữ gì, kể cả hạng còn phòng trong cùng yêu cầu', async () => {
    const all = await roomIds(DOUBLE);
    for (const id of all) {
      await db.query("INSERT INTO room_locks (room_id, start_date, end_date, lock_type) VALUES ($1, $2, $3, 'maintenance')", [id, IN, OUT]);
    }
    const res = await hold({
      rooms: [
        { roomType: TWIN, quantity: 1 },
        { roomType: DOUBLE, quantity: 1 },
      ],
    }).expect(409);
    expect(res.body.error.code).toBe('ROOMS_UNAVAILABLE');
    expect((await db.query('SELECT 1 FROM bookings')).rowCount).toBe(0);
    expect((await db.query("SELECT 1 FROM room_locks WHERE lock_type = 'hold'")).rowCount).toBe(0);
  });

  test('nhiều người cùng giành phòng cuối: đúng một người được', async () => {
    const [, ...others] = await roomIds(DOUBLE);
    for (const id of others) {
      await db.query("INSERT INTO room_locks (room_id, start_date, end_date, lock_type) VALUES ($1, $2, $3, 'maintenance')", [id, IN, OUT]);
    }
    // Mở sẵn kết nối, nếu không các yêu cầu chạy lần lượt và test không bắt được lỗi bán trùng phòng
    await Promise.all(Array.from({ length: 10 }, () => db.query('SELECT pg_sleep(0.05)')));
    const results = await Promise.all(Array.from({ length: 8 }, () => hold()));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
  });

  test('quá 10 phút thì phòng trống trở lại và giữ lại được, dù đơn chưa bị dọn', async () => {
    const before = await available();
    await hold({ rooms: [{ roomType: DOUBLE, quantity: 3 }], adults: 3 }).expect(201);
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second'");
    await db.query("UPDATE room_locks SET expires_at = now() - interval '1 second'");
    expect(await available()).toBe(before);
    await hold().expect(201);
  });

  test.each([
    ['thiếu ngày', { checkin: undefined, checkout: undefined }],
    ['ngày quá khứ', { checkin: addDays(today(), -1), checkout: today() }],
    ['quá 3 phòng', { rooms: [{ roomType: DOUBLE, quantity: 4 }], adults: 4 }],
    ['không chọn phòng', { rooms: [] }],
    ['số lượng 0', { rooms: [{ roomType: DOUBLE, quantity: 0 }] }],
    [
      'trùng hạng phòng',
      {
        rooms: [
          { roomType: DOUBLE, quantity: 1 },
          { roomType: DOUBLE, quantity: 1 },
        ],
      },
    ],
    ['vượt sức chứa', { adults: 12 }],
    ['ít người lớn hơn số phòng', { adults: 1, rooms: [{ roomType: DOUBLE, quantity: 2 }] }],
  ])('từ chối %s', async (_name, extra) => {
    const res = await hold(extra).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('hạng phòng không tồn tại thì 404', async () => {
    const res = await hold({ rooms: [{ roomType: 'khong-co', quantity: 1 }] }).expect(404);
    expect(res.body.error.message).toBe('Không tìm thấy hạng phòng');
  });
});
