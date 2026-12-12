const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, clearBookings, addDays } = require('../helpers');
const { releaseExpiredHolds, startReleaseJob } = require('../../src/modules/carts/releaseHolds');

// MB01-102: tự nhả phòng của giỏ / đơn hết hạn giữ (BR09). Khách chủ động hủy đã có DELETE /api/carts/:id.
const IN = nextMonday(50);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';

afterEach(clearBookings);
afterAll(() => db.pool.end());

const cart = async () =>
  (
    await request(app)
      .post('/api/carts')
      .send({ checkIn: IN, checkOut: OUT, rooms: [{ roomTypeSlug: DOUBLE, ratePlan: 'flexible' }] })
      .expect(201)
  ).body.data;
const statusOf = async (id) => (await db.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0].status;
const locks = async (id) => (await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [id])).rowCount;
const set = (id, sql) => db.query(`UPDATE bookings SET ${sql} WHERE id = $1`, [id]);
const expire = (id) => set(id, "hold_expires_at = now() - interval '1 second'");

describe('releaseExpiredHolds', () => {
  test('giỏ quá hạn chuyển sang expired và khóa bị xóa; giỏ còn hạn giữ nguyên', async () => {
    const old = await cart();
    const fresh = await cart();
    await expire(old.cartId);
    expect(await releaseExpiredHolds()).toBe(1);
    expect(await statusOf(old.cartId)).toBe('expired');
    expect(await locks(old.cartId)).toBe(0);
    expect(await statusOf(fresh.cartId)).toBe('holding');
    expect(await locks(fresh.cartId)).toBe(1);
    const res = await request(app).get(`/api/carts/${old.cartId}`).set('X-Cart-Token', old.cartToken).expect(409);
    expect(res.body.error.code).toBe('HOLD_EXPIRED');
  });

  test('đơn chờ thanh toán quá hạn cũng được nhả', async () => {
    const c = await cart();
    await set(c.cartId, "status = 'pending_payment'");
    await expire(c.cartId);
    expect(await releaseExpiredHolds()).toBe(1);
    expect(await statusOf(c.cartId)).toBe('expired');
  });

  test('không đụng đơn đã xác nhận, đơn đã thanh toán và khóa bảo trì', async () => {
    const confirmed = await cart();
    const paid = await cart();
    await set(confirmed.cartId, "status = 'confirmed'");
    await set(paid.cartId, "status = 'pending_payment', payment_status = 'paid', paid_at = now()");
    await expire(confirmed.cartId);
    await expire(paid.cartId);
    await db.query(
      "INSERT INTO room_locks (room_id, start_date, end_date, lock_type) SELECT id, $1, $2, 'maintenance' FROM rooms ORDER BY id DESC LIMIT 1",
      [IN, OUT],
    );
    expect(await releaseExpiredHolds()).toBe(0);
    expect(await statusOf(confirmed.cartId)).toBe('confirmed');
    expect(await statusOf(paid.cartId)).toBe('pending_payment');
    expect((await db.query("SELECT 1 FROM room_locks WHERE lock_type = 'maintenance'")).rowCount).toBe(1);
  });

  test('job chạy định kỳ tự nhả giỏ quá hạn và dừng được', async () => {
    const c = await cart();
    await expire(c.cartId);
    const stop = startReleaseJob({ intervalMs: 50 });
    try {
      for (let i = 0; i < 40 && (await statusOf(c.cartId)) !== 'expired'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(await statusOf(c.cartId)).toBe('expired');
    } finally {
      await stop();
    }
  });
});
