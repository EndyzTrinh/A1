const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, tokenFor, clearBookings, addDays } = require('../helpers');
const { releaseExpiredHolds } = require('../../src/modules/carts/releaseHolds');

// MB01-105: chuyển giỏ thành đơn chờ thanh toán (BR15, BR17).
const IN = nextMonday(70);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';

afterEach(clearBookings);
afterAll(() => db.pool.end());

const GUEST = { fullName: 'Nguyễn Thị Khách', email: 'khach.dat@example.com', phone: '0901234567' };
const makeCart = async (rooms = [{ roomTypeSlug: DOUBLE, ratePlan: 'flexible' }], auth) => {
  const req = request(app).post('/api/carts');
  if (auth) req.set('Authorization', auth);
  return (await req.send({ checkIn: IN, checkOut: OUT, rooms }).expect(201)).body.data;
};
const book = (cart, extra = {}, token = cart.cartToken) => {
  const req = request(app).post('/api/bookings');
  if (token) req.set('X-Cart-Token', token);
  return req.send({ cartId: cart.cartId, guest: GUEST, paymentMethod: 'vnpay', ...extra });
};
const row = async (id) => (await db.query('SELECT * FROM bookings WHERE id = $1', [id])).rows[0];
const lockCount = async (id) => (await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [id])).rowCount;

describe('POST /api/bookings', () => {
  test('tạo đơn chờ thanh toán: cấp mã ML-ddmm-nnnn, lưu thông tin khách, giữ nguyên tiền và hạn giữ', async () => {
    const cart = await makeCart();
    const res = await book(cart, { specialRequests: 'Phòng tầng cao' }).expect(201);
    const d = res.body.data;
    expect(d.code).toMatch(/^ML-\d{4}-\d{4,}$/);
    expect(d).toMatchObject({
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'vnpay',
      holdExpiresAt: cart.holdExpiresAt,
      guest: GUEST,
      specialRequests: 'Phòng tầng cao',
      checkIn: IN,
      checkOut: OUT,
      nights: 2,
    });
    expect(d.pricing.total).toBe(cart.pricing.total);
    expect(d.rooms).toHaveLength(1);
    const b = await row(cart.cartId);
    expect(b).toMatchObject({ code: d.code, status: 'pending_payment', guest_email: GUEST.email, total_amount: cart.pricing.total });
    expect(await lockCount(cart.cartId)).toBe(1);
  });

  test('đơn chờ thanh toán quá 10 phút thì bị nhả', async () => {
    const cart = await makeCart();
    await book(cart).expect(201);
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE id = $1", [cart.cartId]);
    expect(await releaseExpiredHolds()).toBe(1);
    expect((await row(cart.cartId)).status).toBe('expired');
  });

  test('giỏ hết hạn trong lúc khách khác đang lấy phòng cùng hạng: không tạo đơn, tránh hai đơn một phòng', async () => {
    const cart = await makeCart();
    const { rows } = await db.query('SELECT id FROM room_types WHERE slug = $1', [DOUBLE]);
    await db.query("UPDATE bookings SET hold_expires_at = clock_timestamp() + interval '1 second' WHERE id = $1", [cart.cartId]);
    const rival = await db.pool.connect();
    try {
      await rival.query('BEGIN');
      await rival.query('SELECT pg_advisory_xact_lock(1003, $1)', [rows[0].id]);
      const pending = book(cart, { paymentMethod: 'pay_at_hotel' }).then((res) => res); // gửi khi còn hạn giữ
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await rival.query('COMMIT');
      const res = await pending;
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('HOLD_EXPIRED');
      expect((await row(cart.cartId)).status).toBe('holding');
    } finally {
      rival.release();
    }
  });

  test('trả tại khách sạn (gói linh hoạt): đơn xác nhận ngay, không còn hạn giữ, phòng vẫn bị chiếm', async () => {
    const available = async () =>
      (await request(app).get(`/api/room-types/${DOUBLE}?checkin=${IN}&checkout=${OUT}`).expect(200)).body.data.availability.availableRooms;
    const before = await available();
    const cart = await makeCart();
    const res = await book(cart, { paymentMethod: 'pay_at_hotel' }).expect(201);
    expect(res.body.data).toMatchObject({ status: 'confirmed', paymentStatus: 'unpaid', holdExpiresAt: null });
    expect(await lockCount(cart.cartId)).toBe(0);
    expect(await releaseExpiredHolds()).toBe(0);
    expect(await available()).toBe(before - 1);
  });

  test('BR15: gói không cho trả tại khách sạn thì 422 và giỏ giữ nguyên', async () => {
    const cart = await makeCart([{ roomTypeSlug: DOUBLE, ratePlan: 'non_refundable' }]);
    const res = await book(cart, { paymentMethod: 'pay_at_hotel' }).expect(422);
    expect(res.body.error.code).toBe('PAY_AT_HOTEL_NOT_ALLOWED');
    expect((await row(cart.cartId)).status).toBe('holding');
  });

  test('khách đăng nhập: đơn gắn với tài khoản, không cần X-Cart-Token với giỏ của mình', async () => {
    const auth = await tokenFor('khach@moclam.local');
    const cart = await makeCart(undefined, auth);
    await book(cart, {}, null).set('Authorization', auth).expect(201);
    expect((await row(cart.cartId)).user_id).not.toBeNull();
  });

  test('giỏ khách vãng lai, đăng nhập sau rồi đặt: đơn gắn với tài khoản đó', async () => {
    const cart = await makeCart();
    await book(cart)
      .set('Authorization', await tokenFor('khach@moclam.local'))
      .expect(201);
    const { rows } = await db.query('SELECT u.email FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = $1', [cart.cartId]);
    expect(rows[0].email).toBe('khach@moclam.local');
  });

  test('thiếu hoặc sai token: 404, không đổi giỏ', async () => {
    const cart = await makeCart();
    await book(cart, {}, null).expect(404);
    const res = await book(cart, {}, 'sai').expect(404);
    expect(res.body.error.message).toBe('Không tìm thấy giỏ đặt phòng');
    expect((await row(cart.cartId)).status).toBe('holding');
  });

  test('giỏ hết hạn: 409 HOLD_EXPIRED; đặt lần hai: 409 CART_CLOSED kèm mã đơn đã tạo', async () => {
    const expired = await makeCart();
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE id = $1", [expired.cartId]);
    expect((await book(expired).expect(409)).body.error.code).toBe('HOLD_EXPIRED');

    const cart = await makeCart();
    const first = await book(cart).expect(201);
    const again = await book(cart).expect(409);
    expect(again.body.error).toMatchObject({ code: 'CART_CLOSED', details: { code: first.body.data.code } });
  });

  test('bấm đặt hai lần cùng lúc: chỉ một đơn được tạo', async () => {
    const cart = await makeCart();
    // Mở sẵn kết nối, nếu không các yêu cầu chạy lần lượt và test không bắt được lỗi tạo đơn hai lần
    await Promise.all(Array.from({ length: 10 }, () => db.query('SELECT pg_sleep(0.05)')));
    const results = await Promise.all(Array.from({ length: 8 }, () => book(cart)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
  });

  test.each([
    ['thiếu cartId', { cartId: undefined }],
    ['thiếu họ tên', { guest: { ...GUEST, fullName: ' ' } }],
    ['email sai', { guest: { ...GUEST, email: 'khong-phai-email' } }],
    ['số điện thoại sai', { guest: { ...GUEST, phone: '123' } }],
    ['phương thức thanh toán lạ', { paymentMethod: 'bitcoin' }],
    ['yêu cầu đặc biệt quá dài', { specialRequests: 'a'.repeat(501) }],
  ])('từ chối %s', async (_name, extra) => {
    const cart = await makeCart();
    const res = await book(cart, extra).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('số điện thoại nước ngoài dạng +mã nước được chấp nhận', async () => {
    const cart = await makeCart();
    await book(cart, { guest: { ...GUEST, phone: '+44 7911 123456' } }).expect(201);
  });
});

// MB01-46: màn xác nhận đặt phòng đọc lại đơn đã tạo.
describe('GET /api/bookings/:id', () => {
  test('đọc đơn đã đặt bằng X-Cart-Token: có mã đơn, khách, phòng, tiền', async () => {
    const cart = await makeCart();
    const created = (await book(cart).expect(201)).body.data;
    const res = await request(app).get(`/api/bookings/${cart.cartId}`).set('X-Cart-Token', cart.cartToken).expect(200);
    expect(res.body.data).toMatchObject({
      bookingId: cart.cartId,
      code: created.code,
      status: 'pending_payment',
      paymentMethod: 'vnpay',
      guest: GUEST,
      checkIn: IN,
      checkOut: OUT,
    });
    expect(res.body.data.pricing.total).toBe(cart.pricing.total);
    expect(res.body.data.rooms).toHaveLength(1);
  });

  test('chủ đơn đã đăng nhập đọc được không cần token', async () => {
    const auth = await tokenFor('khach@moclam.local');
    const cart = await makeCart(undefined, auth);
    await book(cart, {}, null).set('Authorization', auth).expect(201);
    await request(app).get(`/api/bookings/${cart.cartId}`).set('Authorization', auth).expect(200);
  });

  test('sai token hoặc không có token: 404', async () => {
    const cart = await makeCart();
    await book(cart).expect(201);
    await request(app).get(`/api/bookings/${cart.cartId}`).expect(404);
    await request(app).get(`/api/bookings/${cart.cartId}`).set('X-Cart-Token', 'sai-token').expect(404);
  });

  test('giỏ chưa đặt chưa phải đơn: 404', async () => {
    const cart = await makeCart();
    await request(app).get(`/api/bookings/${cart.cartId}`).set('X-Cart-Token', cart.cartToken).expect(404);
  });
});

