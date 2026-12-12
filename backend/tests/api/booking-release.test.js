const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, clearBookings, addDays } = require('../helpers');
const { releaseExpired, startReleaseJob } = require('../../src/modules/bookings/bookings.jobs');

// MB01-102: tự nhả phòng khi hết 10 phút giữ hoặc khi khách hủy (BR09).
const IN = nextMonday(50);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';

afterEach(clearBookings);
afterAll(() => db.pool.end());

const hold = async () =>
  (
    await request(app)
      .post('/api/booking-holds')
      .send({ checkin: IN, checkout: OUT, adults: 2, rooms: [{ roomType: DOUBLE, quantity: 1 }] })
      .expect(201)
  ).body.data;
const release = (code, token) => {
  const req = request(app).delete(`/api/booking-holds/${code}`);
  return token === undefined ? req : req.set('X-Hold-Token', token);
};
const available = async () =>
  (await request(app).get(`/api/room-types/${DOUBLE}?checkin=${IN}&checkout=${OUT}`).expect(200)).body.data.availability.availableRooms;
const booking = async (code) => (await db.query('SELECT * FROM bookings WHERE code = $1', [code])).rows[0];
const locks = async (id) => (await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [id])).rowCount;
const expire = (code) => db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE code = $1", [code]);
const setStatus = (code, sql) => db.query(`UPDATE bookings SET ${sql} WHERE code = $1`, [code]);

describe('Tự nhả khi hết hạn giữ', () => {
  test('đơn quá hạn chuyển sang expired và khóa bị xóa; đơn còn hạn giữ nguyên', async () => {
    const old = await hold();
    const fresh = await hold();
    await expire(old.code);
    expect(await releaseExpired()).toBe(1);
    expect((await booking(old.code)).status).toBe('expired');
    expect(await locks((await booking(old.code)).id)).toBe(0);
    expect((await booking(fresh.code)).status).toBe('holding');
    expect(await locks((await booking(fresh.code)).id)).toBe(1);
  });

  test('đơn chờ thanh toán quá hạn cũng được nhả, phòng trống trở lại', async () => {
    const before = await available();
    const h = await hold();
    await setStatus(h.code, "status = 'pending_payment'");
    await expire(h.code);
    expect(await available()).toBe(before - 1);
    expect(await releaseExpired()).toBe(1);
    expect(await available()).toBe(before);
  });

  test('không đụng đơn đã xác nhận, đơn đã thanh toán và khóa bảo trì', async () => {
    const confirmed = await hold();
    const paid = await hold();
    await setStatus(confirmed.code, "status = 'confirmed'");
    await setStatus(paid.code, "status = 'pending_payment', payment_status = 'paid', paid_at = now()");
    await expire(confirmed.code);
    await expire(paid.code);
    await db.query(
      "INSERT INTO room_locks (room_id, start_date, end_date, lock_type) SELECT id, $1, $2, 'maintenance' FROM rooms ORDER BY id DESC LIMIT 1",
      [IN, OUT],
    );
    expect(await releaseExpired()).toBe(0);
    expect((await booking(confirmed.code)).status).toBe('confirmed');
    expect((await booking(paid.code)).status).toBe('pending_payment');
    expect((await db.query("SELECT 1 FROM room_locks WHERE lock_type = 'maintenance'")).rowCount).toBe(1);
  });

  test('job chạy định kỳ tự nhả đơn quá hạn và dừng được', async () => {
    const h = await hold();
    await expire(h.code);
    const stop = startReleaseJob({ intervalMs: 50 });
    try {
      for (let i = 0; i < 40 && (await booking(h.code)).status !== 'expired'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await booking(h.code)).status).toBe('expired');
    } finally {
      await stop();
    }
  });
});

describe('DELETE /api/booking-holds/:code – khách hủy giữ phòng', () => {
  test('đúng holdToken: đơn thành cancelled, phòng trống ngay; gọi lại vẫn 204', async () => {
    const before = await available();
    const h = await hold();
    await release(h.code, h.holdToken).expect(204);
    const b = await booking(h.code);
    expect(b).toMatchObject({ status: 'cancelled', cancel_reason: 'Khách hủy giữ phòng' });
    expect(b.cancelled_at).not.toBeNull();
    expect(await locks(b.id)).toBe(0);
    expect(await available()).toBe(before);
    await release(h.code, h.holdToken).expect(204);
  });

  test('thiếu hoặc sai token, hoặc mã đơn không có: 404 và không đổi gì', async () => {
    const h = await hold();
    const other = await hold();
    await release(h.code).expect(404);
    await release(h.code, 'sai').expect(404);
    await release(h.code, other.holdToken).expect(404);
    await release('ML-0000-9999', h.holdToken).expect(404);
    expect((await booking(h.code)).status).toBe('holding');
  });

  test('đơn đã xác nhận hoặc đã thanh toán thì 409, không hủy qua đường này', async () => {
    const h = await hold();
    await setStatus(h.code, "status = 'confirmed'");
    const res = await release(h.code, h.holdToken).expect(409);
    expect(res.body.error.code).toBe('BOOKING_NOT_RELEASABLE');
    await setStatus(h.code, "status = 'pending_payment', payment_status = 'paid', paid_at = now()");
    await release(h.code, h.holdToken).expect(409);
  });

  test('trình duyệt ở miền frontend được gửi header X-Hold-Token', async () => {
    const res = await request(app)
      .options('/api/booking-holds/ML-0000-0001')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'DELETE')
      .expect(204);
    expect(res.headers['access-control-allow-headers']).toContain('X-Hold-Token');
  });
});
