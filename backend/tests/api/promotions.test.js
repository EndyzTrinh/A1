const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, tokenFor, clearBookings, addDays } = require('../helpers');
const { releaseExpiredHolds } = require('../../src/modules/carts/releaseHolds');
const promotions = require('../../src/modules/promotions/promotions.service');

// MB01-115: áp mã vào giỏ, gỡ, thay, tự tính lại, trừ lượt khi đơn xác nhận. Mã thử tạo quanh thời điểm chạy test
// nên không phụ thuộc hạn của mã mẫu.
const IN = nextMonday(70);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';
const GUEST = { fullName: 'Nguyễn Thị Khách', email: 'khach.ma@example.com', phone: '0901234567' };

const addPromo = (code, fields = {}) => {
  const cols = {
    code, title_vi: `Mã ${code}`, discount_type: 'percent', discount_value: 10, max_discount: 2000000,
    starts_at: new Date(Date.now() - 86400000), ends_at: new Date(Date.now() + 86400000), ...fields,
  };
  const keys = Object.keys(cols);
  return db.query(`INSERT INTO promotions (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(cols));
};

beforeEach(async () => {
  const { rows } = await db.query("SELECT id FROM rate_plans WHERE code = 'non_refundable'");
  await addPromo('TEST10', { excluded_rate_plan_ids: [rows[0].id] });
  await addPromo('TEST300', { discount_type: 'amount', discount_value: 300000, max_discount: null });
});
afterEach(async () => {
  await clearBookings();
  await db.query("DELETE FROM promotions WHERE code LIKE 'TEST%'");
});
afterAll(() => db.pool.end());

const makeCart = async ({ rooms = [{ roomTypeSlug: DOUBLE }], auth } = {}) => {
  const req = request(app).post('/api/carts');
  if (auth) req.set('Authorization', auth);
  return (await req.send({ checkIn: IN, checkOut: OUT, rooms }).expect(201)).body.data;
};
const call = (method, cart, path, body) =>
  request(app)[method](`/api/carts/${cart.cartId}${path}`).set('X-Cart-Token', cart.cartToken).send(body);
const apply = (cart, code, extra = {}) => call('post', cart, '/promotion', { code, ...extra });
const book = (cart, { email = GUEST.email, paymentMethod = 'pay_at_hotel' } = {}) =>
  request(app).post('/api/bookings').set('X-Cart-Token', cart.cartToken).send({ cartId: cart.cartId, guest: { ...GUEST, email }, paymentMethod });
const usedCount = async (code) => (await db.query('SELECT used_count FROM promotions WHERE code = $1', [code])).rows[0].used_count;
const usage = async (cart) => (await db.query('SELECT * FROM booking_promotions WHERE booking_id = $1', [cart.cartId])).rows[0];

describe('POST /api/carts/:id/promotion', () => {
  test('áp mã không phân biệt hoa thường: giảm trên tiền phòng, tính lại phí và VAT, chưa trừ lượt', async () => {
    const cart = await makeCart();
    const { data } = (await apply(cart, ' test10 ').expect(200)).body;
    const discount = Math.round(cart.pricing.roomSubtotal * 0.1);
    const taxable = cart.pricing.subtotal - discount;
    const fee = Math.round(taxable * 0.05);
    expect(data.promotion).toMatchObject({ code: 'TEST10', discountType: 'percent', discount });
    expect(data.pricing).toMatchObject({ discount, serviceFee: fee, total: taxable + fee + Math.round((taxable + fee) * 0.1) });
    expect(await usedCount('TEST10')).toBe(0);
    const again = await call('get', cart, '').expect(200);
    expect(again.body.data.pricing.total).toBe(data.pricing.total);
  });

  test('mã không tồn tại hoặc sai dạng: 422 PROMO_INVALID; bỏ trống: 400; sai token: 404', async () => {
    const cart = await makeCart();
    for (const code of ['KHONGCO', 'a!', "x' OR 1=1"]) {
      expect((await apply(cart, code).expect(422)).body.error).toMatchObject({ code: 'PROMO_INVALID', message: 'Mã ưu đãi không hợp lệ' });
    }
    await apply(cart, '').expect(400);
    await apply(cart, 123).expect(400);
    await apply({ ...cart, cartToken: 'sai' }, 'TEST10').expect(404);
  });

  test('giỏ đã có mã khác: hỏi trước, replace = true mới thay (R1)', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    const ask = await apply(cart, 'TEST300').expect(422);
    expect(ask.body.error).toMatchObject({ code: 'PROMO_ALREADY_APPLIED', details: { currentCode: 'TEST10', newDiscount: 300000 } });
    expect((await call('get', cart, '')).body.data.promotion.code).toBe('TEST10');
    await apply(cart, 'TEST10').expect(200); // áp lại đúng mã đang dùng thì không hỏi
    const res = await apply(cart, 'TEST300', { replace: true }).expect(200);
    expect(res.body.data.promotion).toMatchObject({ code: 'TEST300', discount: 300000 });
  });

  test('gỡ mã: tổng về như trước khi áp', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    const res = await call('delete', cart, '/promotion').expect(200);
    expect(res.body.data).toMatchObject({ promotion: null, pricing: cart.pricing });
  });
});

describe('giỏ thay đổi sau khi áp mã', () => {
  test('thêm phòng thì số tiền giảm tăng theo', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    const { data } = (await call('post', cart, '/rooms', { roomTypeSlug: DOUBLE }).expect(201)).body;
    expect(data.pricing.discount).toBe(Math.round(data.pricing.roomSubtotal * 0.1));
    expect(data.promotionRemoved).toBeNull();
  });

  test('đổi sang gói bị loại trừ: gỡ mã và báo lý do', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    const { data } = (await call('patch', cart, `/rooms/${cart.rooms[0].detailId}`, { ratePlan: 'non_refundable' }).expect(200)).body;
    expect(data).toMatchObject({ promotion: null, promotionRemoved: { code: 'TEST10', reason: 'PROMO_NOT_APPLICABLE' }, pricing: { discount: 0 } });
  });
});

describe('lượt dùng khi đặt đơn (R9, R10)', () => {
  test('trả tại khách sạn: đơn xác nhận nên trừ lượt ngay, đơn giữ mã và số tiền giảm', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    const res = await book(cart).expect(201);
    expect(res.body.data.promotion.code).toBe('TEST10');
    expect(res.body.data.pricing.discount).toBeGreaterThan(0);
    expect(await usedCount('TEST10')).toBe(1);
    expect(await usage(cart)).toMatchObject({ status: 'consumed', email: GUEST.email });
  });

  test('thanh toán online: chưa trừ lượt đến khi xác nhận; gọi consume hai lần chỉ trừ một', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    await book(cart, { paymentMethod: 'vnpay' }).expect(201);
    expect(await usedCount('TEST10')).toBe(0);
    await db.withTransaction((c) => promotions.consume(c, cart.cartId));
    await db.withTransaction((c) => promotions.consume(c, cart.cartId));
    expect(await usedCount('TEST10')).toBe(1);
  });

  test('mã vừa hết lượt: gỡ mã, trả tổng mới, giỏ còn giữ phòng và đặt lại được', async () => {
    const cart = await makeCart();
    await apply(cart, 'TEST10').expect(200);
    await db.query("UPDATE promotions SET usage_limit = 1, used_count = 1 WHERE code = 'TEST10'");
    const res = await book(cart).expect(422);
    expect(res.body.error).toMatchObject({ code: 'PROMO_USED_UP', details: { removedCode: 'TEST10', pricing: { discount: 0, total: cart.pricing.total } } });
    expect((await call('get', cart, '').expect(200)).body.data.promotion).toBeNull();
    expect((await book(cart).expect(201)).body.data.pricing.total).toBe(cart.pricing.total);
  });

  test('hai khách tranh lượt cuối: chỉ một đơn được giảm', async () => {
    await db.query("UPDATE promotions SET usage_limit = 1 WHERE code = 'TEST10'");
    const carts = [await makeCart(), await makeCart()];
    for (const cart of carts) await apply(cart, 'TEST10').expect(200);
    await Promise.all(Array.from({ length: 10 }, () => db.query('SELECT pg_sleep(0.05)'))); // mở sẵn kết nối để chạy song song thật
    const results = await Promise.all(carts.map((cart, i) => book(cart, { email: `khach${i}@example.com` })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(await usedCount('TEST10')).toBe(1);
  });

  test('giới hạn mỗi khách: vãng lai đếm theo email, không phân biệt hoa thường', async () => {
    await db.query("UPDATE promotions SET per_user_limit = 1 WHERE code = 'TEST10'");
    const first = await makeCart();
    await apply(first, 'TEST10').expect(200);
    await book(first).expect(201);
    const second = await makeCart();
    await apply(second, 'TEST10').expect(200); // giỏ vãng lai chưa có email nên chưa biết
    expect((await book(second, { email: 'KHACH.MA@example.com' }).expect(422)).body.error.code).toBe('PROMO_USED_UP');
  });

  test('giới hạn mỗi khách: thành viên bị báo ngay khi áp mã', async () => {
    await db.query("UPDATE promotions SET per_user_limit = 1 WHERE code = 'TEST10'");
    const auth = await tokenFor('khach@moclam.local');
    const first = await makeCart({ auth });
    await apply(first, 'TEST10').expect(200);
    await book(first).expect(201);
    const second = await makeCart({ auth });
    expect((await apply(second, 'TEST10').expect(422)).body.error.code).toBe('PROMO_USED_UP');
  });

  test('giỏ hết hạn hoặc khách hủy giỏ: mã được bỏ, lượt không đổi', async () => {
    const [expired, cancelled] = [await makeCart(), await makeCart()];
    for (const cart of [expired, cancelled]) await apply(cart, 'TEST10').expect(200);
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE id = $1", [expired.cartId]);
    await releaseExpiredHolds();
    await call('delete', cancelled, '').expect(204);
    expect((await usage(expired)).status).toBe('released');
    expect((await usage(cancelled)).status).toBe('released');
    expect(await usedCount('TEST10')).toBe(0);
  });
});
