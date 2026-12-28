const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, addDays, clearBookings, tokenFor, roomIds, weekdayPrice } = require('../helpers');

afterEach(clearBookings);
afterAll(() => db.pool.end());

const MON = nextMonday(50);
const WED = addDays(MON, 2);

const create = (body, headers = {}) => request(app).post('/api/carts').set(headers).send({ checkIn: MON, checkOut: WED, ...body });

async function newCart(rooms = [{ roomTypeSlug: 'saigon-balcony-double' }], extra = {}) {
  const res = await create({ rooms, ...extra }).expect(201);
  return { id: res.body.data.cartId, token: res.body.data.cartToken, data: res.body.data };
}

describe('MB01-100 – POST /api/carts tạo giỏ và giữ phòng', () => {
  test('tạo giỏ: trạng thái holding, giữ 10 phút, chốt giá, trả cartToken một lần', async () => {
    const res = await create({
      rooms: [{ roomTypeSlug: 'saigon-balcony-double', ratePlan: 'breakfast', adults: 2 }],
      addons: [{ code: 'airport_pickup', quantity: 1 }],
    }).expect(201);
    const d = res.body.data;
    expect(d.cartToken).toMatch(/^[0-9a-f]{64}$/);
    expect(d).toMatchObject({ status: 'holding', source: 'website', checkIn: MON, checkOut: WED, nights: 2, allowPayAtHotel: false });
    expect(d.secondsLeft).toBeGreaterThan(590);
    expect(d.secondsLeft).toBeLessThanOrEqual(600);

    const room = (await weekdayPrice(2100000, MON)) + (await weekdayPrice(2100000, addDays(MON, 1))) + 2 * 360000;
    expect(d.rooms).toHaveLength(1);
    expect(d.rooms[0]).toMatchObject({ roomType: { slug: 'saigon-balcony-double' }, ratePlan: { code: 'breakfast' }, subtotal: room });
    expect(d.addons).toEqual([expect.objectContaining({ code: 'airport_pickup', quantity: 1, total: 450000, status: 'confirmed' })]);
    const fee = Math.round((room + 450000) * 0.05);
    expect(d.pricing).toMatchObject({ roomSubtotal: room, addonsSubtotal: 450000, serviceFee: fee, total: room + 450000 + fee + Math.round((room + 450000 + fee) * 0.1) });

    // CSDL: token chỉ lưu dạng hash, phòng vật lý bị khóa hold đến hold_expires_at
    const { rows } = await db.query('SELECT code, cart_token_hash, hold_expires_at FROM bookings WHERE id = $1', [d.cartId]);
    expect(rows[0].code).toBe(`CART-${d.cartId}`);
    expect(rows[0].cart_token_hash).not.toBe(d.cartToken);
    const locks = await db.query("SELECT * FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [d.cartId]);
    expect(locks.rows).toHaveLength(1);
    expect(new Date(locks.rows[0].expires_at).getTime()).toBe(new Date(rows[0].hold_expires_at).getTime());
  });

  test('giữ phòng làm giảm số phòng trống của hạng đó', async () => {
    await newCart([{ roomTypeSlug: 'moc-lam-suite' }, { roomTypeSlug: 'moc-lam-suite', adults: 1 }]);
    const res = await request(app).get(`/api/availability?checkin=${MON}&checkout=${WED}&roomType=moc-lam-suite`).expect(200);
    expect(res.body.data[0].availableRooms).toBe(1);
  });

  test('hết phòng -> 409 ROOM_UNAVAILABLE, không để lại giỏ dở dang', async () => {
    await newCart([{ roomTypeSlug: 'moc-lam-suite' }, { roomTypeSlug: 'moc-lam-suite' }, { roomTypeSlug: 'moc-lam-suite' }]);
    const res = await create({ rooms: [{ roomTypeSlug: 'moc-lam-suite' }] }).expect(409);
    expect(res.body.error).toMatchObject({ code: 'ROOM_UNAVAILABLE', details: { roomTypeSlug: 'moc-lam-suite', available: 0 } });
    const { rows } = await db.query("SELECT count(*)::int AS n FROM bookings WHERE status = 'holding'");
    expect(rows[0].n).toBe(1);
  });

  test('20 khách cùng giữ phòng cuối cùng: đúng 1 giỏ thành công, còn lại 409 (TB10)', async () => {
    const ids = await roomIds('dong-khoi-balcony-twin');
    const last = ids[ids.length - 1];
    for (const id of ids.slice(0, -1)) {
      await db.query(
        `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, reason) VALUES ($1, $2, $3, 'maintenance', 'test TB10')`,
        [id, MON, WED],
      );
    }
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => create({ rooms: [{ roomTypeSlug: 'dong-khoi-balcony-twin' }] }, { 'X-Forwarded-For': `203.0.113.${i + 1}` })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(19);
    const { rows } = await db.query("SELECT room_id FROM room_locks WHERE lock_type = 'hold'");
    expect(rows).toEqual([{ room_id: last }]);
  });

  test('khách đã đăng nhập: giỏ gắn user_id, xem được bằng Bearer token không cần X-Cart-Token', async () => {
    const bearer = await tokenFor('khach@moclam.local');
    const res = await create({ rooms: [{ roomTypeSlug: 'saigon-balcony-double' }] }, { Authorization: bearer }).expect(201);
    await request(app).get(`/api/carts/${res.body.data.cartId}`).set('Authorization', bearer).expect(200);
    const other = await tokenFor('letan@moclam.local');
    await request(app).get(`/api/carts/${res.body.data.cartId}`).set('Authorization', other).expect(404);
  });

  test.each([
    ['quá 3 phòng', { rooms: Array(4).fill({ roomTypeSlug: 'saigon-balcony-double' }) }, 422, 'MAX_ROOMS'],
    ['vượt sức chứa', { rooms: [{ roomTypeSlug: 'verdant-calm-balcony-double', adults: 2, children: 1 }] }, 422, 'CAPACITY_EXCEEDED'],
    ['nguồn reception', { rooms: [{ roomTypeSlug: 'saigon-balcony-double' }], source: 'reception' }, 400, 'VALIDATION_ERROR'],
    ['ngày quá khứ', { rooms: [{ roomTypeSlug: 'saigon-balcony-double' }], checkIn: '2020-01-01', checkOut: '2020-01-02' }, 400, 'VALIDATION_ERROR'],
    ['31 đêm', { rooms: [{ roomTypeSlug: 'saigon-balcony-double' }], checkOut: addDays(MON, 31) }, 400, 'VALIDATION_ERROR'],
  ])('%s -> %i %s', async (name, body, status, code) => {
    const res = await create(body).expect(status);
    expect(res.body.error.code).toBe(code);
  });
});

describe('MB01-100 – xem và sửa giỏ', () => {
  test('GET cần đúng X-Cart-Token; sai token trả 404 (không lộ giỏ người khác)', async () => {
    const { id, token } = await newCart();
    const ok = await request(app).get(`/api/carts/${id}`).set('X-Cart-Token', token).expect(200);
    expect(ok.body.data.cartToken).toBeUndefined();
    await request(app).get(`/api/carts/${id}`).expect(404);
    await request(app).get(`/api/carts/${id}`).set('X-Cart-Token', 'a'.repeat(64)).expect(404);
    await request(app).get('/api/carts/abc').set('X-Cart-Token', token).expect(400);
  });

  test('thêm phòng đến tối đa 3 (BR08), không gia hạn thời gian giữ', async () => {
    const { id, token, data } = await newCart();
    const add = () => request(app).post(`/api/carts/${id}/rooms`).set('X-Cart-Token', token);
    const r2 = await add().send({ roomTypeSlug: 'family-two-double', adults: 4 }).expect(201);
    expect(r2.body.data.rooms).toHaveLength(2);
    expect(r2.body.data.holdExpiresAt).toBe(data.holdExpiresAt);
    expect(r2.body.data.pricing.roomSubtotal).toBe(data.pricing.roomSubtotal + r2.body.data.rooms[1].subtotal);
    await add().send({ roomTypeSlug: 'saigon-balcony-double' }).expect(201);
    const r4 = await add().send({ roomTypeSlug: 'saigon-balcony-double' }).expect(422);
    expect(r4.body.error.code).toBe('MAX_ROOMS');
    const locks = await db.query('SELECT count(*)::int AS n FROM room_locks WHERE booking_id = $1', [id]);
    expect(locks.rows[0].n).toBe(3);
  });

  test('thêm phòng cùng hạng giữ phòng vật lý khác', async () => {
    const { id, token } = await newCart([{ roomTypeSlug: 'moc-lam-suite' }]);
    await request(app).post(`/api/carts/${id}/rooms`).set('X-Cart-Token', token).send({ roomTypeSlug: 'moc-lam-suite' }).expect(201);
    const { rows } = await db.query('SELECT DISTINCT room_id FROM booking_details WHERE booking_id = $1', [id]);
    expect(rows).toHaveLength(2);
  });

  test('đổi gói giá và số khách của một phòng, tổng tiền tính lại', async () => {
    const { id, token, data } = await newCart([{ roomTypeSlug: 'saigon-balcony-double', ratePlan: 'flexible' }]);
    const detailId = data.rooms[0].detailId;
    const res = await request(app)
      .patch(`/api/carts/${id}/rooms/${detailId}`)
      .set('X-Cart-Token', token)
      .send({ ratePlan: 'non_refundable', adults: 1, children: 1 })
      .expect(200);
    const room = res.body.data.rooms[0];
    expect(room).toMatchObject({ ratePlan: { code: 'non_refundable', refundable: false }, adults: 1, children: 1 });
    expect(room.nightly.map((n) => n.price)).toEqual(data.rooms[0].nightly.map((n) => Math.round(n.price * 0.85)));
    expect(res.body.data.pricing.total).toBeLessThan(data.pricing.total);

    const bad = await request(app).patch(`/api/carts/${id}/rooms/${detailId}`).set('X-Cart-Token', token).send({ adults: 3 }).expect(422);
    expect(bad.body.error.code).toBe('CAPACITY_EXCEEDED');
    await request(app).patch(`/api/carts/${id}/rooms/999999`).set('X-Cart-Token', token).send({ adults: 1 }).expect(404);
  });

  test('bỏ một phòng: nhả khóa phòng đó, giảm add-on giới hạn theo phòng; không bỏ được phòng cuối', async () => {
    const { id, token, data } = await newCart(
      [{ roomTypeSlug: 'saigon-balcony-double' }, { roomTypeSlug: 'saigon-balcony-twin' }],
      { addons: [{ code: 'extra_breakfast', quantity: 8 }] },
    );
    expect(data.addons[0].quantity).toBe(8);
    const res = await request(app).delete(`/api/carts/${id}/rooms/${data.rooms[1].detailId}`).set('X-Cart-Token', token).expect(200);
    expect(res.body.data.rooms).toHaveLength(1);
    expect(res.body.data.addons[0]).toMatchObject({ quantity: 4, total: 180000 * 4 * 2 });
    const locks = await db.query('SELECT count(*)::int AS n FROM room_locks WHERE booking_id = $1', [id]);
    expect(locks.rows[0].n).toBe(1);
    const last = await request(app).delete(`/api/carts/${id}/rooms/${data.rooms[0].detailId}`).set('X-Cart-Token', token).expect(422);
    expect(last.body.error.code).toBe('CART_EMPTY');
  });

  test('đặt lại add-on: thay toàn bộ danh sách, add-on theo tình trạng chờ xác nhận', async () => {
    const { id, token } = await newCart([{ roomTypeSlug: 'saigon-balcony-double' }], { addons: [{ code: 'spa_60', quantity: 2 }] });
    const res = await request(app)
      .put(`/api/carts/${id}/addons`)
      .set('X-Cart-Token', token)
      .send({ items: [{ code: 'decoration', quantity: 1 }, { code: 'early_checkin', quantity: 1 }] })
      .expect(200);
    expect(res.body.data.addons.map((a) => [a.code, a.total, a.status])).toEqual([
      ['decoration', 500000, 'confirmed'],
      ['early_checkin', 0, 'pending_confirmation'],
    ]);
    expect(res.body.data.pricing.addonsSubtotal).toBe(500000);
    const over = await request(app).put(`/api/carts/${id}/addons`).set('X-Cart-Token', token).send({ items: [{ code: 'decoration', quantity: 2 }] }).expect(422);
    expect(over.body.error.code).toBe('ADDON_LIMIT');
    const empty = await request(app).put(`/api/carts/${id}/addons`).set('X-Cart-Token', token).send({ items: [] }).expect(200);
    expect(empty.body.data.addons).toEqual([]);
  });
});

describe('MB01-100 – hết hạn và hủy giỏ', () => {
  test('quá thời gian giữ: xem/sửa trả 409 HOLD_EXPIRED, phòng được coi là trống ngay', async () => {
    const { id, token } = await newCart([{ roomTypeSlug: 'moc-lam-suite' }]);
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE id = $1", [id]);
    await db.query("UPDATE room_locks SET expires_at = now() - interval '1 second' WHERE booking_id = $1", [id]);
    const res = await request(app).get(`/api/carts/${id}`).set('X-Cart-Token', token).expect(409);
    expect(res.body.error.code).toBe('HOLD_EXPIRED');
    await request(app).post(`/api/carts/${id}/rooms`).set('X-Cart-Token', token).send({ roomTypeSlug: 'moc-lam-suite' }).expect(409);
    const avail = await request(app).get(`/api/availability?checkin=${MON}&checkout=${WED}&roomType=moc-lam-suite`).expect(200);
    expect(avail.body.data[0].availableRooms).toBe(3);
  });

  test('hủy giỏ: 204, nhả phòng, sau đó không thao tác được nữa', async () => {
    const { id, token } = await newCart([{ roomTypeSlug: 'moc-lam-suite' }]);
    await request(app).delete(`/api/carts/${id}`).expect(404); // thiếu token
    await request(app).delete(`/api/carts/${id}`).set('X-Cart-Token', token).expect(204);
    const { rows } = await db.query('SELECT status, cancelled_at FROM bookings WHERE id = $1', [id]);
    expect(rows[0].status).toBe('cancelled');
    expect(rows[0].cancelled_at).not.toBeNull();
    const locks = await db.query('SELECT count(*)::int AS n FROM room_locks WHERE booking_id = $1', [id]);
    expect(locks.rows[0].n).toBe(0);
    const again = await request(app).get(`/api/carts/${id}`).set('X-Cart-Token', token).expect(409);
    expect(again.body.error.code).toBe('CART_CLOSED');
    await request(app).delete(`/api/carts/${id}`).set('X-Cart-Token', token).expect(409);
  });
});

describe('MB01-106 – mỗi khách giữ tối đa 2 giỏ cùng lúc', () => {
  const rooms = [{ roomTypeSlug: 'saigon-balcony-double' }];
  const from = (ip) => ({ 'X-Forwarded-For': ip });
  const expectBlocked = async (headers) => {
    const res = await create({ rooms }, headers).expect(422);
    expect(res.body.error).toMatchObject({ code: 'MAX_CARTS', details: { maxCarts: 2 } });
    return res.body.error;
  };

  test('khách vãng lai: giỏ thứ 3 bị từ chối, không giữ thêm phòng; IP khác vẫn tạo được', async () => {
    await create({ rooms }, from('203.0.113.1')).expect(201);
    await create({ rooms }, from('203.0.113.1')).expect(201);
    const error = await expectBlocked(from('203.0.113.1'));
    expect(error.message).toContain('tối đa 2 giỏ');
    expect(error.details.retryAfterSeconds).toBeGreaterThan(590);
    expect(error.details.retryAfterSeconds).toBeLessThanOrEqual(600);
    const locks = await db.query("SELECT count(*)::int AS n FROM room_locks WHERE lock_type = 'hold'");
    expect(locks.rows[0].n).toBe(2);
    await create({ rooms }, from('203.0.113.2')).expect(201);
  });

  test('CSDL không lưu IP gốc', async () => {
    await create({ rooms }, from('203.0.113.1')).expect(201);
    const { rows } = await db.query('SELECT guest_key FROM bookings');
    expect(rows[0].guest_key).toMatch(/^[0-9a-f]{64}$/);
  });

  test('IPv6: đổi địa chỉ trong cùng dải mạng vẫn là một khách', async () => {
    await create({ rooms }, from('2001:db8:1:1::1')).expect(201);
    await create({ rooms }, from('2001:db8:1:1::2')).expect(201);
    await expectBlocked(from('2001:db8:1:1::3'));
  });

  test('khách đã đăng nhập đếm theo tài khoản, đổi IP vẫn bị chặn, không tính chung với khách vãng lai cùng IP', async () => {
    const Authorization = await tokenFor('khach@moclam.local');
    await create({ rooms }, { Authorization, ...from('203.0.113.1') }).expect(201);
    await create({ rooms }, { Authorization, ...from('203.0.113.2') }).expect(201);
    await expectBlocked({ Authorization, ...from('203.0.113.3') });
    await create({ rooms }, from('203.0.113.1')).expect(201);
  });

  test('hủy một giỏ hoặc một giỏ hết hạn thì tạo được giỏ mới', async () => {
    const a = await create({ rooms }, from('203.0.113.1')).expect(201);
    const b = await create({ rooms }, from('203.0.113.1')).expect(201);
    await request(app).delete(`/api/carts/${a.body.data.cartId}`).set('X-Cart-Token', a.body.data.cartToken).expect(204);
    await create({ rooms }, from('203.0.113.1')).expect(201);
    await expectBlocked(from('203.0.113.1'));
    await db.query("UPDATE bookings SET hold_expires_at = now() - interval '1 second' WHERE id = $1", [b.body.data.cartId]);
    await create({ rooms }, from('203.0.113.1')).expect(201);
  });

  test('đơn chờ thanh toán còn hạn giữ vẫn tính, đơn đã xác nhận thì không', async () => {
    const guest = { fullName: 'Nguyễn Văn A', email: 'a@example.test', phone: '0901234567' };
    const book = (cart, paymentMethod) =>
      request(app).post('/api/bookings').set('X-Cart-Token', cart.cartToken).send({ cartId: cart.cartId, guest, paymentMethod }).expect(201);
    const a = await create({ rooms }, from('203.0.113.1')).expect(201);
    const b = await create({ rooms }, from('203.0.113.1')).expect(201);
    await book(a.body.data, 'vnpay');
    await expectBlocked(from('203.0.113.1'));
    await book(b.body.data, 'pay_at_hotel');
    await create({ rooms }, from('203.0.113.1')).expect(201);
  });

  test('20 yêu cầu cùng lúc của một khách: đúng 2 giỏ', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => create({ rooms }, from('203.0.113.1'))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 422)).toHaveLength(18);
  });
});
