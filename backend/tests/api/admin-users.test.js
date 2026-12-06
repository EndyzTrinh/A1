const request = require('supertest');
const app = require('../../src/app');
const { db, tokenFor } = require('../helpers');
const { signAccessToken } = require('../../src/middlewares/auth');

let admin;
let receptionist;
let guest;

beforeAll(async () => {
  admin = await tokenFor('admin@moclam.local');
  receptionist = await tokenFor('letan@moclam.local');
  guest = await tokenFor('khach@moclam.local');
});
afterAll(() => db.pool.end());

const userId = async (email) => (await db.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id;

describe('MB01-86 – Phân quyền truy cập API quản trị (PF02.3)', () => {
  test('401 khi chưa đăng nhập hoặc token sai', async () => {
    await request(app).get('/api/admin/users').expect(401);
    const bad = signAccessToken({ id: 1, role: 'admin' }).slice(0, -2) + 'xx';
    const res = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${bad}`).expect(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  test('403 với Khách và Lễ tân', async () => {
    await request(app).get('/api/admin/users').set('Authorization', guest).expect(403);
    await request(app).get('/api/admin/users').set('Authorization', receptionist).expect(403);
    await request(app).post('/api/admin/users/invite').set('Authorization', receptionist)
      .send({ email: 'x@moclam.local', fullName: 'X', role: 'admin' }).expect(403);
  });

  test('ma trận quyền: Lễ tân xem được, Khách không', async () => {
    const res = await request(app).get('/api/admin/permissions/matrix').set('Authorization', receptionist).expect(200);
    const perm = Object.fromEntries(res.body.data.permissions.map((p) => [p.code, p.roles]));
    expect(perm['bookings.manage']).toEqual({ guest: false, receptionist: true, admin: true });
    expect(perm['users.manage']).toEqual({ guest: false, receptionist: false, admin: true });
    expect(perm['rooms.manage'].receptionist).toBe(false); // BR05
    await request(app).get('/api/admin/permissions/matrix').set('Authorization', guest).expect(403);
  });
});

describe('MB01-86 – Danh sách người dùng', () => {
  test('liệt kê, tìm kiếm và lọc theo vai trò', async () => {
    const all = await request(app).get('/api/admin/users').set('Authorization', admin).expect(200);
    expect(all.body.meta.total).toBeGreaterThanOrEqual(3);
    expect(all.body.data[0]).not.toHaveProperty('password_hash');

    const byRole = await request(app).get('/api/admin/users?role=receptionist').set('Authorization', admin).expect(200);
    expect(byRole.body.data.every((u) => u.role === 'receptionist')).toBe(true);

    const search = await request(app).get('/api/admin/users?q=KHÁCH').set('Authorization', admin).expect(200);
    expect(search.body.data.map((u) => u.email)).toContain('khach@moclam.local');
  });

  test('404 và 400 với mã người dùng sai', async () => {
    await request(app).get('/api/admin/users/99999').set('Authorization', admin).expect(404);
    await request(app).get('/api/admin/users/abc').set('Authorization', admin).expect(400);
  });
});

describe('MB01-86 – Mời nhân viên và kích hoạt (FR01.07, BR05)', () => {
  test('mời Lễ tân, kích hoạt bằng link, link chỉ dùng một lần', async () => {
    const res = await request(app).post('/api/admin/users/invite').set('Authorization', admin)
      .send({ email: 'Moi.LeTan@moclam.local', fullName: 'Nguyễn Lễ Tân', role: 'receptionist' }).expect(201);
    expect(res.body.data.user).toMatchObject({ email: 'moi.letan@moclam.local', role: 'receptionist', status: 'invited' });
    const token = new URL(res.body.data.inviteUrl).searchParams.get('token');

    // mật khẩu yếu bị từ chối (BR02)
    await request(app).post('/api/auth/accept-invite').send({ token, password: 'abcdefgh' }).expect(400);
    await request(app).post('/api/auth/accept-invite').send({ token, password: 'LeTan2026' }).expect(200);
    await request(app).post('/api/auth/accept-invite').send({ token, password: 'LeTan2026' }).expect(410);

    const u = await db.query("SELECT status, password_hash FROM users WHERE email = 'moi.letan@moclam.local'");
    expect(u.rows[0].status).toBe('active');
    expect(u.rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/); // bcrypt
  });

  test('gửi lại lời mời làm link cũ hết hiệu lực', async () => {
    const send = () => request(app).post('/api/admin/users/invite').set('Authorization', admin)
      .send({ email: 'gui.lai@moclam.local', fullName: 'Gửi Lại', role: 'admin' }).expect(201);
    const first = new URL((await send()).body.data.inviteUrl).searchParams.get('token');
    const second = new URL((await send()).body.data.inviteUrl).searchParams.get('token');
    await request(app).post('/api/auth/accept-invite').send({ token: first, password: 'Admin2026' }).expect(410);
    await request(app).post('/api/auth/accept-invite').send({ token: second, password: 'Admin2026' }).expect(200);
  });

  test('từ chối email đã có tài khoản, vai trò Khách và dữ liệu sai', async () => {
    const post = (body) => request(app).post('/api/admin/users/invite').set('Authorization', admin).send(body);
    expect((await post({ email: 'KHACH@moclam.local', fullName: 'Trùng', role: 'receptionist' })).status).toBe(409); // BR01
    expect((await post({ email: 'a@moclam.local', fullName: 'Khách', role: 'guest' })).status).toBe(400);
    expect((await post({ email: 'khong-phai-email', fullName: 'Sai', role: 'admin' })).status).toBe(400);
  });
});

describe('MB01-86 – Đổi vai trò, khóa/mở khóa, đặt lại mật khẩu', () => {
  test('khóa tài khoản có hiệu lực ngay với token đang dùng, mở khóa lại được', async () => {
    const id = await userId('letan@moclam.local');
    await request(app).get('/api/admin/permissions/matrix').set('Authorization', receptionist).expect(200);

    const locked = await request(app).patch(`/api/admin/users/${id}/status`).set('Authorization', admin)
      .send({ status: 'locked' }).expect(200);
    expect(locked.body.data.status).toBe('locked');
    const res = await request(app).get('/api/admin/permissions/matrix').set('Authorization', receptionist).expect(401);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');

    await request(app).patch(`/api/admin/users/${id}/status`).set('Authorization', admin).send({ status: 'active' }).expect(200);
    await request(app).get('/api/admin/permissions/matrix').set('Authorization', receptionist).expect(200);
  });

  test('đổi vai trò Lễ tân <-> Quản trị, quyền đổi theo ngay', async () => {
    const id = await userId('letan@moclam.local');
    await request(app).patch(`/api/admin/users/${id}/role`).set('Authorization', admin).send({ role: 'admin' }).expect(200);
    await request(app).get('/api/admin/users').set('Authorization', receptionist).expect(200);
    const back = await request(app).patch(`/api/admin/users/${id}/role`).set('Authorization', admin)
      .send({ role: 'receptionist' }).expect(200);
    expect(back.body.data.role).toBe('receptionist');
    await request(app).get('/api/admin/users').set('Authorization', receptionist).expect(403);
  });

  test('không tự khóa hay tự hạ quyền chính mình; không nâng tài khoản Khách', async () => {
    const me = await userId('admin@moclam.local');
    expect((await request(app).patch(`/api/admin/users/${me}/status`).set('Authorization', admin)
      .send({ status: 'locked' })).status).toBe(409);
    expect((await request(app).patch(`/api/admin/users/${me}/role`).set('Authorization', admin)
      .send({ role: 'receptionist' })).status).toBe(409);
    const guestId = await userId('khach@moclam.local');
    expect((await request(app).patch(`/api/admin/users/${guestId}/role`).set('Authorization', admin)
      .send({ role: 'admin' })).status).toBe(422);
    expect((await request(app).patch(`/api/admin/users/${guestId}/status`).set('Authorization', admin)
      .send({ status: 'deleted' })).status).toBe(400);
  });

  test('đặt lại mật khẩu: link 30 phút, dùng một lần (BR04)', async () => {
    const id = await userId('khach@moclam.local');
    const res = await request(app).post(`/api/admin/users/${id}/reset-password`).set('Authorization', admin).expect(200);
    const minutes = (new Date(res.body.data.resetExpiresAt) - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(29);
    expect(minutes).toBeLessThanOrEqual(30);
    const token = new URL(res.body.data.resetUrl).searchParams.get('token');
    await request(app).post('/api/auth/reset-password').send({ token, password: 'KhachMoi2026' }).expect(200);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'KhachMoi2026' }).expect(410);
  });

  test('link đặt lại mật khẩu hết hạn bị từ chối', async () => {
    const id = await userId('khach@moclam.local');
    const res = await request(app).post(`/api/admin/users/${id}/reset-password`).set('Authorization', admin).expect(200);
    await db.query("UPDATE user_tokens SET expires_at = now() - interval '1 second' WHERE user_id = $1 AND used_at IS NULL", [id]);
    const token = new URL(res.body.data.resetUrl).searchParams.get('token');
    await request(app).post('/api/auth/reset-password').send({ token, password: 'KhachMoi2026' }).expect(410);
  });
});
