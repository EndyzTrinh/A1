const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, tokenFor, clearBookings, addDays, today } = require('../helpers');

// MB01-116: "Đơn của tôi" và hủy đơn (UC14, UC15, BR18).
const IN = nextMonday(70);
const DOUBLE = 'saigon-balcony-double';
const GUEST = { fullName: 'Nguyễn Thị Khách', email: 'khach.huy@example.com', phone: '0901234567' };
const REASON = { reason: 'change_plan' };
let owner;

beforeAll(async () => {
  owner = await tokenFor('khach@moclam.local');
  await db.query(
    `INSERT INTO users (full_name, email, role_id, status) SELECT 'Khách Thứ Hai', 'khach2.huy@moclam.local', id, 'active' FROM roles WHERE code = 'guest'`,
  );
  await db.query(
    `INSERT INTO promotions (code, title_vi, discount_type, discount_value, max_discount, starts_at, ends_at)
     VALUES ('TESTHUY', 'Mã thử hủy', 'percent', 10, 2000000, now() - interval '1 day', now() + interval '1 day')`,
  );
});
afterEach(async () => {
  await clearBookings();
  await db.query("UPDATE promotions SET used_count = 0 WHERE code = 'TESTHUY'");
});
afterAll(async () => {
  await db.query("DELETE FROM promotions WHERE code = 'TESTHUY'");
  await db.query("DELETE FROM users WHERE email = 'khach2.huy@moclam.local'");
  await db.pool.end();
});

/** Đặt một đơn qua API; auth = đơn của thành viên, không có = khách vãng lai. */
async function book({ checkIn = IN, auth, paymentMethod = 'pay_at_hotel', ratePlan = 'flexible', promo } = {}) {
  const headers = auth ? { Authorization: auth } : {};
  const body = { checkIn, checkOut: addDays(checkIn, 2), rooms: [{ roomTypeSlug: DOUBLE, ratePlan }] };
  const cart = (await request(app).post('/api/carts').set(headers).send(body).expect(201)).body.data;
  const token = { 'X-Cart-Token': cart.cartToken };
  if (promo) await request(app).post(`/api/carts/${cart.cartId}/promotion`).set(token).send({ code: promo }).expect(200);
  const { data } = (await request(app).post('/api/bookings').set({ ...headers, ...token })
    .send({ cartId: cart.cartId, guest: GUEST, paymentMethod }).expect(201)).body;
  return { id: data.bookingId, total: data.pricing.total, token };
}
/** Giả lập cổng thanh toán đã xác nhận (MB01-113 chưa có). */
async function markPaid({ id, total }) {
  await db.query("UPDATE bookings SET status = 'confirmed', payment_status = 'paid', paid_at = now(), hold_expires_at = NULL WHERE id = $1", [id]);
  await db.query("INSERT INTO payments (booking_id, provider, txn_ref, amount, status, paid_at) VALUES ($1, 'vnpay', $2, $3, 'paid', now())", [id, `TEST-${id}`, total]);
}
const cancel = (id, headers, body = REASON) => request(app).post(`/api/bookings/${id}/cancel`).set(headers).send(body);
const quote = (id, headers) => request(app).get(`/api/bookings/${id}/cancel-quote`).set(headers);
const row = async (id) => (await db.query('SELECT * FROM bookings WHERE id = $1', [id])).rows[0];
const refunds = async (id) =>
  (await db.query("SELECT t.* FROM transactions t JOIN payments p ON p.id = t.payment_id WHERE p.booking_id = $1 AND t.kind = 'refund'", [id])).rows;
const history = (auth, qs = '') => request(app).get(`/api/me/bookings${qs}`).set('Authorization', auth);

describe('GET /api/me/bookings', () => {
  test('chia tab; chỉ thấy đơn của mình; giỏ chưa đặt và giỏ đã hủy không phải đơn', async () => {
    const later = await book({ auth: owner, checkIn: addDays(IN, 7) });
    const sooner = await book({ auth: owner });
    const dropped = await book({ auth: owner });
    await cancel(dropped.id, { Authorization: owner }).expect(200);
    const done = await book({ auth: owner });
    await db.query("UPDATE bookings SET status = 'completed' WHERE id = $1", [done.id]);
    await book({ auth: await tokenFor('khach2.huy@moclam.local') });
    const cart = (await request(app).post('/api/carts').set('Authorization', owner)
      .send({ checkIn: IN, checkOut: addDays(IN, 1), rooms: [{ roomTypeSlug: DOUBLE }] }).expect(201)).body.data;
    await request(app).delete(`/api/carts/${cart.cartId}`).set('Authorization', owner).expect(204);

    const upcoming = (await history(owner).expect(200)).body;
    expect(upcoming.data.map((b) => b.bookingId)).toEqual([sooner.id, later.id]);
    expect(upcoming.data[0]).toMatchObject({ status: 'confirmed', nights: 2, checkIn: IN, total: sooner.total, canCancel: true, rooms: [{ slug: DOUBLE }] });
    expect((await history(owner, '?tab=completed')).body.data.map((b) => b.bookingId)).toEqual([done.id]);
    const cancelled = (await history(owner, '?tab=cancelled')).body.data;
    expect(cancelled.map((b) => b.bookingId)).toEqual([dropped.id]);
    expect(cancelled[0].canCancel).toBe(false);
  });

  test('phân trang; tham số sai: 400; chưa đăng nhập: 401; Lễ tân: 403', async () => {
    for (let i = 0; i < 3; i += 1) await book({ auth: owner });
    const res = await history(owner, '?page=2&pageSize=2').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ tab: 'upcoming', page: 2, pageSize: 2, total: 3, totalPages: 2 });
    for (const qs of ['?tab=la', '?page=0', '?pageSize=500']) await history(owner, qs).expect(400);
    await request(app).get('/api/me/bookings').expect(401);
    await history(await tokenFor('letan@moclam.local')).expect(403);
  });
});

describe('hủy đơn', () => {
  test('đã thanh toán, hủy sớm: hoàn 100%, tạo yêu cầu hoàn chờ xử lý, phòng trống lại', async () => {
    const available = async () =>
      (await request(app).get(`/api/room-types/${DOUBLE}?checkin=${IN}&checkout=${addDays(IN, 2)}`)).body.data.availability.availableRooms;
    const before = await available();
    const b = await book({ auth: owner, paymentMethod: 'vnpay' });
    await markPaid(b);
    expect(await available()).toBe(before - 1);

    const q = (await quote(b.id, { Authorization: owner }).expect(200)).body.data;
    expect(q).toMatchObject({ policy: 'free', cancelFee: 0, refundAmount: b.total, paidAmount: b.total });
    const res = await cancel(b.id, { Authorization: owner }, { ...REASON, note: 'Đổi lịch công tác', expectedRefund: q.refundAmount }).expect(200);
    expect(res.body.data).toMatchObject({
      status: 'cancelled', paymentStatus: 'paid', canCancel: false,
      cancellation: { reason: 'change_plan', note: 'Đổi lịch công tác', cancelFee: 0, refundAmount: b.total },
    });
    expect(await available()).toBe(before);
    expect(await refunds(b.id)).toEqual([expect.objectContaining({ status: 'pending', amount: b.total })]);
    const log = await db.query("SELECT actor_id FROM audit_logs WHERE action = 'booking.cancel' AND entity_id = $1", [String(b.id)]);
    expect(log.rows[0].actor_id).toBe((await row(b.id)).cancelled_by);
  });

  test('hủy trong 48 giờ: thu đêm đầu; số tiền hoàn đổi so với lúc xem thì hỏi lại', async () => {
    const b = await book({ checkIn: addDays(today(), 1), paymentMethod: 'vnpay' });
    await markPaid(b);
    const res = await cancel(b.id, b.token, { ...REASON, expectedRefund: b.total }).expect(409);
    expect(res.body.error.code).toBe('CANCEL_QUOTE_CHANGED');
    expect((await row(b.id)).status).toBe('confirmed');
    const { refundAmount, cancelFee, policy } = res.body.error.details;
    expect(policy).toBe('late_fee');
    expect(cancelFee).toBeGreaterThan(0);
    expect(refundAmount + cancelFee).toBe(b.total);
    await cancel(b.id, b.token, { ...REASON, expectedRefund: refundAmount }).expect(200);
    expect((await refunds(b.id))[0].amount).toBe(refundAmount);
  });

  test('gói Không hoàn hủy: vẫn hủy được để trả phòng, không tạo yêu cầu hoàn', async () => {
    const b = await book({ ratePlan: 'non_refundable', paymentMethod: 'momo' });
    await markPaid(b);
    const res = await cancel(b.id, b.token).expect(200);
    expect(res.body.data.cancellation).toMatchObject({ refundAmount: 0, cancelFee: b.total });
    expect(await refunds(b.id)).toEqual([]);
  });

  test('đơn chờ thanh toán: hủy không phí, nhả khóa giữ phòng và đóng lần thanh toán đang chờ', async () => {
    const b = await book({ paymentMethod: 'vnpay' });
    await db.query("INSERT INTO payments (booking_id, provider, txn_ref, amount) VALUES ($1, 'vnpay', 'CHO-1', $2)", [b.id, b.total]);
    await cancel(b.id, b.token).expect(200);
    expect((await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [b.id])).rowCount).toBe(0);
    expect((await db.query('SELECT status FROM payments WHERE booking_id = $1', [b.id])).rows[0].status).toBe('cancelled');
  });

  test('đơn dùng mã ưu đãi: hoàn lại lượt (R9)', async () => {
    const b = await book({ promo: 'TESTHUY' });
    const used = async () => (await db.query("SELECT used_count FROM promotions WHERE code = 'TESTHUY'")).rows[0].used_count;
    expect(await used()).toBe(1);
    await cancel(b.id, b.token).expect(200);
    expect(await used()).toBe(0);
  });

  test('bấm hủy nhiều lần cùng lúc: chỉ một lần được, chỉ một yêu cầu hoàn', async () => {
    const b = await book({ paymentMethod: 'vnpay' });
    await markPaid(b);
    await Promise.all(Array.from({ length: 10 }, () => db.query('SELECT pg_sleep(0.05)')));
    const results = await Promise.all(Array.from({ length: 5 }, () => cancel(b.id, b.token)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 422, 422, 422, 422]);
    expect(await refunds(b.id)).toHaveLength(1);
  });

  test('đơn đã check-in: 422 CANCEL_NOT_ALLOWED, cả khi xem trước', async () => {
    const b = await book();
    await db.query("UPDATE bookings SET status = 'checked_in' WHERE id = $1", [b.id]);
    expect((await quote(b.id, b.token).expect(422)).body.error.code).toBe('CANCEL_NOT_ALLOWED');
    expect((await cancel(b.id, b.token).expect(422)).body.error.code).toBe('CANCEL_NOT_ALLOWED');
  });

  test('không hủy được đơn của người khác, hoặc giỏ chưa đặt: 404; thiếu lý do: 400', async () => {
    const b = await book({ auth: owner });
    const other = { Authorization: await tokenFor('khach2.huy@moclam.local') };
    await quote(b.id, other).expect(404);
    await cancel(b.id, other).expect(404);
    await cancel(b.id, {}).expect(404);
    await cancel(b.id, { Authorization: owner }, {}).expect(400);
    await cancel(b.id, { Authorization: owner }, { ...REASON, expectedRefund: -1 }).expect(400);
    expect((await row(b.id)).status).toBe('confirmed');
    const cart = (await request(app).post('/api/carts').send({ checkIn: IN, checkOut: addDays(IN, 1), rooms: [{ roomTypeSlug: DOUBLE }] })).body.data;
    await cancel(cart.cartId, { 'X-Cart-Token': cart.cartToken }).expect(404);
  });

  test('đơn lễ tân đặt hộ (không có giỏ): chủ tài khoản vẫn xem và hủy được', async () => {
    const b = await book({ auth: owner });
    await db.query("UPDATE bookings SET cart_token_hash = NULL, source = 'reception' WHERE id = $1", [b.id]);
    await request(app).get(`/api/bookings/${b.id}`).set('Authorization', owner).expect(200);
    await cancel(b.id, { Authorization: owner }).expect(200);
  });
});
