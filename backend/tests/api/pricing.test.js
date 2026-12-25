const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, addDays, weekdayPrice } = require('../helpers');

afterAll(() => db.pool.end());

const MON = nextMonday(40);
const WED = addDays(MON, 2);

const quote = (body) => request(app).post('/api/pricing/quote').send(body);

describe('MB01-104 – POST /api/pricing/quote', () => {
  test('tiền phòng theo mùa + gói Kèm ăn sáng + add-on + phí DV 5% + VAT 10%', async () => {
    const res = await quote({
      checkIn: MON,
      checkOut: WED,
      rooms: [{ roomTypeSlug: 'saigon-balcony-double', ratePlan: 'breakfast', adults: 2 }],
      addons: [{ code: 'airport_pickup', quantity: 2 }, { code: 'extra_breakfast', quantity: 1 }],
    }).expect(200);

    const n1 = (await weekdayPrice(2100000, MON)) + 360000;
    const n2 = (await weekdayPrice(2100000, addDays(MON, 1))) + 360000;
    const room = n1 + n2;
    const addons = 2 * 450000 + 180000 * 1 * 2; // ăn sáng thêm: 1 suất × 2 đêm
    const fee = Math.round((room + addons) * 0.05);
    const vat = Math.round((room + addons + fee) * 0.1);

    const { data } = res.body;
    expect(data.rooms[0]).toMatchObject({
      roomType: { slug: 'saigon-balcony-double' },
      ratePlan: { code: 'breakfast', includesBreakfast: true },
      nights: 2,
      subtotal: room,
    });
    expect(data.rooms[0].nightly.map((n) => n.price)).toEqual([n1, n2]);
    expect(data.addons).toEqual([
      expect.objectContaining({ code: 'airport_pickup', quantity: 2, unitPrice: 450000, total: 900000 }),
      expect.objectContaining({ code: 'extra_breakfast', quantity: 1, total: 360000 }),
    ]);
    expect(data.pricing).toEqual({
      roomSubtotal: room,
      addonsSubtotal: addons,
      subtotal: room + addons,
      discount: 0,
      serviceFeePct: 5,
      serviceFee: fee,
      vatPct: 10,
      vat,
      total: room + addons + fee + vat,
      currency: 'VND',
    });
  });

  test('VAT và phí dịch vụ đọc từ bảng settings (VAT là tham số)', async () => {
    await db.query("UPDATE settings SET value = '8' WHERE key = 'VAT_PCT'");
    try {
      const res = await quote({ checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'saigon-balcony-double' }] }).expect(200);
      const p = res.body.data.pricing;
      expect(p.vatPct).toBe(8);
      expect(p.vat).toBe(Math.round((p.subtotal + p.serviceFee) * 0.08));
    } finally {
      await db.query("UPDATE settings SET value = '10' WHERE key = 'VAT_PCT'");
    }
  });

  test('nhiều phòng, gói Không hoàn hủy giảm 15% từng đêm; add-on theo tình trạng tính 0 đ', async () => {
    const res = await quote({
      checkIn: MON,
      checkOut: addDays(MON, 1),
      rooms: [
        { roomTypeSlug: 'moc-lam-suite', ratePlan: 'non_refundable' },
        { roomTypeSlug: 'moc-lam-suite', ratePlan: 'flexible', adults: 1, children: 1 },
      ],
      addons: [{ code: 'late_checkout', quantity: 1 }],
    }).expect(200);
    const base = await weekdayPrice(5000000, MON);
    expect(res.body.data.rooms.map((r) => r.subtotal)).toEqual([Math.round(base * 0.85), base]);
    expect(res.body.data.addons[0]).toMatchObject({ code: 'late_checkout', total: 0, requiresConfirmation: true });
  });

  test('add-on số lượng 0 bị bỏ qua', async () => {
    const res = await quote({
      checkIn: MON,
      checkOut: WED,
      rooms: [{ roomTypeSlug: 'saigon-balcony-double' }],
      addons: [{ code: 'spa_60', quantity: 0 }],
    }).expect(200);
    expect(res.body.data.addons).toEqual([]);
  });

  test.each([
    ['thiếu ngày', { rooms: [{ roomTypeSlug: 'moc-lam-suite' }] }, 400, 'VALIDATION_ERROR'],
    ['không có phòng', { checkIn: MON, checkOut: WED, rooms: [] }, 400, 'VALIDATION_ERROR'],
    ['hạng không tồn tại', { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'khong-co' }] }, 404, 'NOT_FOUND'],
    ['vượt sức chứa', { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite', adults: 3 }] }, 422, 'CAPACITY_EXCEEDED'],
    ['gói không tồn tại', { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite', ratePlan: 'vip' }] }, 422, 'RATE_PLAN_NOT_AVAILABLE'],
    [
      'quá 3 phòng',
      { checkIn: MON, checkOut: WED, rooms: Array(4).fill({ roomTypeSlug: 'saigon-balcony-double' }) },
      422,
      'MAX_ROOMS',
    ],
    [
      'đón sân bay 3 lượt',
      { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite' }], addons: [{ code: 'airport_pickup', quantity: 3 }] },
      422,
      'ADDON_LIMIT',
    ],
    [
      'add-on không tồn tại',
      { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite' }], addons: [{ code: 'massage_x' }] },
      422,
      'ADDON_NOT_FOUND',
    ],
    ['số khách không phải số nguyên', { checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite', adults: '2' }] }, 400, 'VALIDATION_ERROR'],
  ])('%s -> %i %s', async (name, body, status, code) => {
    const res = await quote(body).expect(status);
    expect(res.body.error.code).toBe(code);
  });

  test('gói bị tắt cho một hạng thì không áp được cho hạng đó', async () => {
    await db.query(
      `DELETE FROM rate_plan_room_types WHERE rate_plan_id = (SELECT id FROM rate_plans WHERE code = 'breakfast')
         AND room_type_id = (SELECT id FROM room_types WHERE slug = 'moc-lam-suite')`,
    );
    try {
      const res = await quote({ checkIn: MON, checkOut: WED, rooms: [{ roomTypeSlug: 'moc-lam-suite', ratePlan: 'breakfast' }] });
      expect(res.status).toBe(422);
      const plans = await request(app).get('/api/rate-plans?roomType=moc-lam-suite').expect(200);
      expect(plans.body.data.map((p) => p.code)).toEqual(['flexible', 'non_refundable']);
    } finally {
      await db.query(
        `INSERT INTO rate_plan_room_types (rate_plan_id, room_type_id)
         SELECT p.id, t.id FROM rate_plans p, room_types t WHERE p.code = 'breakfast' AND t.slug = 'moc-lam-suite'`,
      );
    }
  });
});

describe('MB01-104 – danh mục gói giá và add-on công khai (P09)', () => {
  test('GET /api/rate-plans trả 3 gói', async () => {
    const res = await request(app).get('/api/rate-plans').expect(200);
    expect(res.body.data.map((p) => p.code)).toEqual(['flexible', 'breakfast', 'non_refundable']);
    expect(res.body.data[2]).toMatchObject({ adjustType: 'percent', adjustValue: -15, refundable: false });
  });

  test('GET /api/addons trả 6 dịch vụ đang bật', async () => {
    const res = await request(app).get('/api/addons').expect(200);
    expect(res.body.data).toHaveLength(6);
    expect(res.body.data[0]).toMatchObject({ code: 'airport_pickup', price: 450000, maxQuantity: 2 });
  });

  test('GET /api/rate-plans?roomType=khong-co -> 404', async () => {
    await request(app).get('/api/rate-plans?roomType=khong-co').expect(404);
  });
});
