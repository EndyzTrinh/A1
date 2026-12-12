process.env.NODE_ENV = 'test';
const config = require('../../src/config');
const { todayIn } = require('../../src/utils/dates');
const request = require('supertest');
const app = require('../../src/app');
const { db, tokenFor } = require('../helpers');

// Ép phiên CSDL sang UTC (như máy chủ thật và CI) để lỗi múi giờ lộ ra trên mọi máy
db.pool.on('connect', (client) => client.query("SET timezone = 'UTC'"));

let admin;
let receptionist;
beforeAll(async () => {
  admin = await tokenFor('admin@moclam.local');
  receptionist = await tokenFor('letan@moclam.local');
});
afterAll(() => db.pool.end());

const logsFor = async (entityId) => (await db.query(
  'SELECT * FROM audit_logs WHERE entity = $1 AND entity_id = $2 ORDER BY id', ['user', String(entityId)],
)).rows;

describe('MB01-87 – Mã yêu cầu (X-Request-Id)', () => {
  test('mỗi response có X-Request-Id; giữ lại mã hợp lệ client gửi lên', async () => {
    const a = await request(app).get('/api/health').expect(200);
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const b = await request(app).get('/api/health').set('X-Request-Id', 'kiem-thu-123').expect(200);
    expect(b.headers['x-request-id']).toBe('kiem-thu-123');
    const c = await request(app).get('/api/health').set('X-Request-Id', 'co dau cach <script>').expect(200);
    expect(c.headers['x-request-id']).not.toBe('co dau cach <script>');
  });

  test('lỗi 404 vẫn có X-Request-Id', async () => {
    const res = await request(app).get('/api/khong-co').expect(404);
    expect(res.headers['x-request-id']).toBeTruthy();
  });
});

describe('MB01-87 – Nhật ký thao tác quản trị (audit_logs)', () => {
  let staffId;

  test('mời nhân viên, đổi vai trò, khóa/mở khóa, đặt lại mật khẩu đều được ghi', async () => {
    const invite = await request(app).post('/api/admin/users/invite').set('Authorization', admin)
      .set('X-Request-Id', 'audit-invite-1')
      .send({ email: 'audit.nv@moclam.local', fullName: 'Nhân viên Audit', role: 'receptionist' }).expect(201);
    staffId = invite.body.data.user.id;
    // Kích hoạt để có thể khóa và đặt lại mật khẩu
    await db.query("UPDATE users SET status = 'active' WHERE id = $1", [staffId]);

    await request(app).patch(`/api/admin/users/${staffId}/role`).set('Authorization', admin).send({ role: 'admin' }).expect(200);
    await request(app).patch(`/api/admin/users/${staffId}/status`).set('Authorization', admin).send({ status: 'locked' }).expect(200);
    await request(app).patch(`/api/admin/users/${staffId}/status`).set('Authorization', admin).send({ status: 'active' }).expect(200);
    const reset = await request(app).post(`/api/admin/users/${staffId}/reset-password`).set('Authorization', admin).expect(200);

    const logs = await logsFor(staffId);
    expect(logs.map((l) => l.action)).toEqual([
      'users.invite', 'users.change_role', 'users.lock', 'users.unlock', 'users.reset_password',
    ]);
    const adminId = (await db.query("SELECT id FROM users WHERE email = 'admin@moclam.local'")).rows[0].id;
    expect(logs.every((l) => l.actor_id === adminId)).toBe(true);
    expect(logs[0].request_id).toBe('audit-invite-1');
    expect(logs[1].before).toEqual({ role: 'receptionist' });
    expect(logs[1].after).toEqual({ role: 'admin' });
    expect(logs[2].after).toEqual({ status: 'locked' });
    // Không lưu link/token đặt lại mật khẩu
    const token = new URL(reset.body.data.resetUrl).searchParams.get('token') || reset.body.data.resetUrl;
    expect(JSON.stringify(logs)).not.toContain(token);
  });

  test('thao tác thất bại không ghi nhật ký', async () => {
    const before = (await logsFor(staffId)).length;
    await request(app).patch(`/api/admin/users/${staffId}/role`).set('Authorization', admin).send({ role: 'guest' }).expect(400);
    await request(app).patch(`/api/admin/users/${staffId}/role`).set('Authorization', receptionist).send({ role: 'admin' }).expect(403);
    expect((await logsFor(staffId)).length).toBe(before);
  });

  test('GET /api/admin/audit-logs: chỉ Quản trị viên, lọc và phân trang', async () => {
    await request(app).get('/api/admin/audit-logs').expect(401);
    await request(app).get('/api/admin/audit-logs').set('Authorization', receptionist).expect(403);

    const all = await request(app).get('/api/admin/audit-logs').set('Authorization', admin).expect(200);
    expect(all.body.meta.total).toBeGreaterThanOrEqual(5);
    expect(all.body.data[0]).toHaveProperty('actorEmail', 'admin@moclam.local');

    const filtered = await request(app)
      .get(`/api/admin/audit-logs?entity=user&entityId=${staffId}&action=users.change_role`)
      .set('Authorization', admin).expect(200);
    expect(filtered.body.meta.total).toBe(1);
    expect(filtered.body.data[0]).toMatchObject({ action: 'users.change_role', after: { role: 'admin' } });

    const paged = await request(app).get('/api/admin/audit-logs?pageSize=2&page=1').set('Authorization', admin).expect(200);
    expect(paged.body.data).toHaveLength(2);
    expect(paged.body.meta).toMatchObject({ page: 1, pageSize: 2 });

    const today = todayIn(config.timezone); // giờ Việt Nam: dùng ngày UTC thì test hỏng từ 0h đến 7h
    const byDate = await request(app).get(`/api/admin/audit-logs?from=${today}&to=${today}`).set('Authorization', admin).expect(200);
    expect(byDate.body.meta.total).toBeGreaterThanOrEqual(5);
    await request(app).get('/api/admin/audit-logs?from=07-12-2026').set('Authorization', admin).expect(400);
  });

  test('Ma trận quyền có quyền audit.view chỉ cho Quản trị viên', async () => {
    const res = await request(app).get('/api/admin/permissions/matrix').set('Authorization', admin).expect(200);
    const perm = Object.fromEntries(res.body.data.permissions.map((p) => [p.code, p.roles]));
    expect(perm['audit.view']).toEqual({ guest: false, receptionist: false, admin: true });
  });
});

describe('MB01-87 – lọc theo ngày tính theo giờ Việt Nam, không theo múi giờ của máy chủ CSDL', () => {
  // 18:30 UTC ngày 10/05 là 01:30 ngày 11/05 ở Việt Nam
  const AT = '2026-05-10T18:30:00Z';
  const count = async (from, to) => (await request(app)
    .get(`/api/admin/audit-logs?entity=kiem-thu-ngay&from=${from}&to=${to}`).set('Authorization', admin).expect(200)).body.meta.total;

  beforeAll(async () => {
    await db.query("INSERT INTO audit_logs (action, entity, created_at) VALUES ('test.ngay', 'kiem-thu-ngay', $1)", [AT]);
  });
  afterAll(() => db.query("DELETE FROM audit_logs WHERE entity = 'kiem-thu-ngay'"));

  test('thao tác lúc 01:30 giờ Việt Nam thuộc ngày hôm đó, không thuộc ngày trước', async () => {
    expect(await count('2026-05-11', '2026-05-11')).toBe(1);
    expect(await count('2026-05-10', '2026-05-10')).toBe(0);
  });
});
