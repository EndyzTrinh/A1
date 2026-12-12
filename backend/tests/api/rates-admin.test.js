process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../../src/app');
const { db, tokenFor } = require('../helpers');

let admin;
let receptionist;
let guest;
let originalPeriods;
let originalSeasons;
let originalPlans;
let originalAddons;

beforeAll(async () => {
  admin = await tokenFor('admin@moclam.local');
  receptionist = await tokenFor('letan@moclam.local');
  guest = await tokenFor('khach@moclam.local');
  originalPeriods = (await db.query('SELECT season_id, start_date, end_date, note FROM season_periods')).rows;
  originalSeasons = (await db.query('SELECT id, name_vi, adjust_pct, color FROM seasons')).rows;
  originalPlans = (await db.query('SELECT * FROM rate_plans')).rows;
  originalAddons = (await db.query('SELECT * FROM addons')).rows;
});

// Trả dữ liệu giá về như seed để các bộ test khác (seed-gia) không bị ảnh hưởng.
afterAll(async () => {
  await db.query('DELETE FROM season_periods');
  for (const p of originalPeriods) {
    await db.query('INSERT INTO season_periods (season_id, start_date, end_date, note) VALUES ($1, $2, $3, $4)', [p.season_id, p.start_date, p.end_date, p.note]);
  }
  for (const s of originalSeasons) {
    await db.query('UPDATE seasons SET name_vi = $2, adjust_pct = $3, color = $4 WHERE id = $1', [s.id, s.name_vi, s.adjust_pct, s.color]);
  }
  await db.query('DELETE FROM rate_plans WHERE id <> ALL($1::int[])', [originalPlans.map((p) => p.id)]);
  for (const p of originalPlans) {
    await db.query(
      'UPDATE rate_plans SET name_vi = $2, adjust_value = $3, is_active = $4, free_cancel_hours = $5, refundable = $6 WHERE id = $1',
      [p.id, p.name_vi, p.adjust_value, p.is_active, p.free_cancel_hours, p.refundable],
    );
  }
  await db.query('DELETE FROM rate_plan_room_types');
  await db.query('INSERT INTO rate_plan_room_types SELECT p.id, t.id FROM rate_plans p CROSS JOIN room_types t');
  await db.query('DELETE FROM addons WHERE id <> ALL($1::int[])', [originalAddons.map((a) => a.id)]);
  for (const a of originalAddons) {
    await db.query('UPDATE addons SET price = $2, max_quantity = $3, is_active = $4 WHERE id = $1', [a.id, a.price, a.max_quantity, a.is_active]);
  }
  await db.pool.end();
});

describe('MB01-42 – Phân quyền màn hình A07', () => {
  test('chưa đăng nhập 401, Lễ tân và Khách 403, Quản trị viên 200', async () => {
    await request(app).get('/api/admin/rates').expect(401);
    await request(app).get('/api/admin/rates').set('Authorization', receptionist).expect(403);
    await request(app).get('/api/admin/rate-plans').set('Authorization', guest).expect(403);
    await request(app).get('/api/admin/addons').set('Authorization', admin).expect(200);
  });
});

describe('MB01-42 – Lưới giá hạng × tháng (BR11)', () => {
  test('năm 2027: 10 hạng × 12 tháng, giá theo mùa và cuối tuần +15%', async () => {
    const { body } = await request(app).get('/api/admin/rates?year=2027').set('Authorization', admin).expect(200);
    const { roomTypes, months } = body.data;
    expect(roomTypes).toHaveLength(10);
    expect(months.map((m) => m.season)).toEqual([
      'high', 'high', 'high', 'low', 'low', 'low', 'low', 'low', 'low', 'low', 'high', 'high',
    ]);
    expect(months[1].mixed).toBe(true); // tháng 2: 16 ngày Cao điểm + 12 ngày Tết, hiển thị mùa chiếm nhiều ngày nhất
    expect(months[1].seasonDays).toEqual({ holiday: 12, high: 16 });
    const t = roomTypes[0];
    const jan = t.months[0];
    expect(jan.weekday).toBe(Math.round(t.basePrice * 1.2));
    expect(jan.weekend).toBe(Math.round(jan.weekday * 1.15));
    expect(t.months[4].weekday).toBe(t.basePrice); // tháng 5 Thấp điểm
  });

  test('năm chưa có lịch mùa: mọi tháng tính giá cơ bản, uncovered = số ngày', async () => {
    const { body } = await request(app).get('/api/admin/rates?year=2029').set('Authorization', admin).expect(200);
    expect(body.data.months.every((m) => m.season === null)).toBe(true);
    expect(body.data.months[0].uncovered).toBe(31);
    expect(body.data.roomTypes[0].months[0].weekday).toBe(body.data.roomTypes[0].basePrice);
  });

  test('year sai trả 400', async () => {
    await request(app).get('/api/admin/rates?year=1999').set('Authorization', admin).expect(400);
  });
});

describe('MB01-42 – Mùa giá và lịch mùa (BR30)', () => {
  test('xem 3 mùa, 12 khoảng ngày, không có khoảng trống', async () => {
    const { body } = await request(app).get('/api/admin/seasons').set('Authorization', admin).expect(200);
    expect(body.data.seasons.map((s) => s.code)).toEqual(['low', 'high', 'holiday']);
    expect(body.data.periods).toHaveLength(12);
    expect(body.data.gaps).toEqual([]);
  });

  test('sửa % mùa Cao điểm làm lưới giá đổi theo, có ghi nhật ký', async () => {
    const high = (await db.query("SELECT id FROM seasons WHERE code = 'high'")).rows[0].id;
    const res = await request(app).patch(`/api/admin/seasons/${high}`).set('Authorization', admin).send({ adjustPct: 25 }).expect(200);
    expect(res.body.data.adjustPct).toBe(25);
    const grid = await request(app).get('/api/admin/rates?year=2027').set('Authorization', admin).expect(200);
    const t = grid.body.data.roomTypes[0];
    expect(t.months[0].weekday).toBe(Math.round(t.basePrice * 1.25));
    const log = await db.query("SELECT * FROM audit_logs WHERE action = 'rates.season_update' ORDER BY id DESC LIMIT 1");
    expect(log.rows[0].before.adjustPct).toBe(20);
    expect(log.rows[0].after.adjustPct).toBe(25);
    await request(app).patch(`/api/admin/seasons/${high}`).set('Authorization', admin).send({ adjustPct: 300 }).expect(400);
    await request(app).patch(`/api/admin/seasons/${high}`).set('Authorization', admin).send({ color: 'do' }).expect(400);
  });

  test('thay lịch mùa: chồng lấn 409, hợp lệ thì lưu và báo khoảng trống', async () => {
    const overlap = await request(app).put('/api/admin/season-periods').set('Authorization', admin).send({ periods: [
      { seasonCode: 'high', startDate: '2027-01-01', endDate: '2027-01-31' },
      { seasonCode: 'low', startDate: '2027-01-31', endDate: '2027-02-28' },
    ] }).expect(409);
    expect(overlap.body.error.code).toBe('SEASON_OVERLAP');

    await request(app).put('/api/admin/season-periods').set('Authorization', admin).send({ periods: [
      { seasonCode: 'khong-co', startDate: '2027-01-01', endDate: '2027-01-31' },
    ] }).expect(400);
    await request(app).put('/api/admin/season-periods').set('Authorization', admin).send({ periods: [] }).expect(400);

    const ok = await request(app).put('/api/admin/season-periods').set('Authorization', admin).send({ periods: [
      { seasonCode: 'low', startDate: '2027-03-01', endDate: '2027-12-31', note: 'Thử' },
      { seasonCode: 'holiday', startDate: '2027-01-01', endDate: '2027-02-14' },
    ] }).expect(200);
    expect(ok.body.data.periods.map((p) => p.startDate)).toEqual(['2027-01-01', '2027-03-01']);
    expect(ok.body.data.gaps).toEqual([{ from: '2027-02-15', to: '2027-02-28' }]);
  });
});

describe('MB01-42 – Gói giá (BR12, BR15, BR18)', () => {
  test('xem 3 gói, mỗi gói áp 10 hạng phòng', async () => {
    const { body } = await request(app).get('/api/admin/rate-plans').set('Authorization', admin).expect(200);
    expect(body.data.map((p) => p.code)).toEqual(['flexible', 'breakfast', 'non_refundable']);
    expect(body.data.every((p) => p.roomTypeIds.length === 10)).toBe(true);
  });

  test('sửa % giảm của gói Không hoàn hủy và thu hẹp hạng áp dụng', async () => {
    const plan = (await db.query("SELECT id FROM rate_plans WHERE code = 'non_refundable'")).rows[0].id;
    const types = (await db.query('SELECT id FROM room_types ORDER BY id LIMIT 3')).rows.map((r) => r.id);
    const res = await request(app).patch(`/api/admin/rate-plans/${plan}`).set('Authorization', admin)
      .send({ adjustValue: -20, roomTypeIds: types }).expect(200);
    expect(res.body.data.adjustValue).toBe(-20);
    expect(res.body.data.roomTypeIds).toEqual(types);
    // Gói không hoàn hủy không được có giờ hủy miễn phí; % ngoài khoảng bị chặn
    await request(app).patch(`/api/admin/rate-plans/${plan}`).set('Authorization', admin).send({ freeCancelHours: 24 }).expect(400);
    await request(app).patch(`/api/admin/rate-plans/${plan}`).set('Authorization', admin).send({ adjustValue: -95 }).expect(400);
    await request(app).patch(`/api/admin/rate-plans/${plan}`).set('Authorization', admin).send({ roomTypeIds: [99999] }).expect(400);
    const after = (await db.query('SELECT adjust_value::float AS v FROM rate_plans WHERE id = $1', [plan])).rows[0].v;
    expect(after).toBe(-20); // lỗi không làm đổi dữ liệu đã lưu
  });

  test('tạo gói mới; trùng mã 409', async () => {
    const body = { code: 'long_stay', name: 'Lưu trú dài ngày', adjustType: 'percent', adjustValue: -10, refundable: true, freeCancelHours: 72 };
    const res = await request(app).post('/api/admin/rate-plans').set('Authorization', admin).send(body).expect(201);
    expect(res.body.data).toMatchObject({ code: 'long_stay', adjustValue: -10, freeCancelHours: 72, isActive: true });
    await request(app).post('/api/admin/rate-plans').set('Authorization', admin).send(body).expect(409);
    await request(app).post('/api/admin/rate-plans').set('Authorization', admin).send({ ...body, code: 'X' }).expect(400);
  });
});

describe('MB01-42 – Dịch vụ thêm (FR06.04)', () => {
  test('xem 6 dịch vụ, sửa giá và giới hạn, tạm ẩn', async () => {
    const list = await request(app).get('/api/admin/addons').set('Authorization', admin).expect(200);
    expect(list.body.data).toHaveLength(6);
    const spa = list.body.data.find((a) => a.code === 'spa_60');
    const res = await request(app).patch(`/api/admin/addons/${spa.id}`).set('Authorization', admin)
      .send({ price: 700000, maxQuantity: 2, isActive: false }).expect(200);
    expect(res.body.data).toMatchObject({ price: 700000, maxQuantity: 2, isActive: false });
    await request(app).patch(`/api/admin/addons/${spa.id}`).set('Authorization', admin).send({ price: -1 }).expect(400);
    await request(app).patch(`/api/admin/addons/${spa.id}`).set('Authorization', admin).send({ unit: 'per_day' }).expect(400);
    await request(app).patch('/api/admin/addons/99999').set('Authorization', admin).send({ price: 1 }).expect(404);
  });

  test('tạo dịch vụ mới', async () => {
    const res = await request(app).post('/api/admin/addons').set('Authorization', admin)
      .send({ code: 'bike_rent', name: 'Thuê xe đạp', price: 120000, unit: 'per_unit', maxQuantity: 2, limitScope: 'per_room' }).expect(201);
    expect(res.body.data).toMatchObject({ code: 'bike_rent', price: 120000, limitScope: 'per_room', isActive: true });
  });
});
