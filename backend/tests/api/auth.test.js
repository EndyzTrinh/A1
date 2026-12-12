const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');
const config = require('../../src/config');
const service = require('../../src/modules/auth/auth.service');
const { db } = require('../helpers');

const PASSWORD = 'MocLam@2026';
const TEST_EMAIL = 'test.auth@example.com';

async function cleanup() {
  await db.query("DELETE FROM users WHERE email LIKE 'test.auth%@example.com'");
  await db.query("UPDATE users SET status = 'active' WHERE email = 'khach@moclam.local'");
}
beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await db.pool.end();
});

const register = (body) => request(app).post('/api/auth/register').send(body);
const validBody = { fullName: 'Nguyễn Văn Test', email: TEST_EMAIL, phone: '0912345678', password: 'Matkhau123' };

describe('MB01-83 – Đăng ký', () => {
  test('201: tạo tài khoản Khách, trả Access + Refresh Token, mật khẩu được băm bcrypt', async () => {
    const res = await register(validBody).expect(201);
    expect(res.body.data).toMatchObject({
      expiresIn: config.tokens.accessMinutes * 60,
      user: { email: TEST_EMAIL, fullName: 'Nguyễn Văn Test', phone: '0912345678', role: 'guest' },
    });
    expect(res.body.data.refreshToken.length).toBeGreaterThan(40);
    const payload = jwt.verify(res.body.data.accessToken, config.jwtSecret);
    expect(payload).toMatchObject({ role: 'guest' });
    const { rows } = await db.query('SELECT password_hash FROM users WHERE email = $1', [TEST_EMAIL]);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('409 khi trùng email, không phân biệt hoa thường (BR01)', async () => {
    await register(validBody).expect(201);
    const res = await register({ ...validBody, email: 'TEST.AUTH@Example.com' }).expect(409);
    expect(res.body.error.code).toBe('EMAIL_EXISTS');
  });

  test.each([
    ['họ tên quá ngắn', { fullName: 'A' }, 'fullName'],
    ['email sai định dạng', { email: 'khong-phai-email' }, 'email'],
    ['số điện thoại sai', { phone: '12345' }, 'phone'],
    ['mật khẩu ngắn', { password: 'abc12' }, 'password'],
    ['mật khẩu thiếu số (BR02)', { password: 'chicochuthoi' }, 'password'],
    ['mật khẩu thiếu chữ (BR02)', { password: '1234567890' }, 'password'],
  ])('400 khi %s', async (_name, patch, field) => {
    const res = await register({ ...validBody, ...patch }).expect(400);
    expect(res.body.error.details.field).toBe(field);
  });
});

describe('MB01-83 – Đăng nhập', () => {
  test('200 với tài khoản mẫu, token dùng được cho API cần đăng nhập', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'khach@moclam.local', password: PASSWORD }).expect(200);
    expect(res.body.data.user).toMatchObject({ email: 'khach@moclam.local', role: 'guest' });
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.data.accessToken}`).expect(200);
    expect(me.body.data).toMatchObject({ email: 'khach@moclam.local', fullName: 'Khách Mẫu', phone: '0900000000', role: 'guest' });
    expect(me.body.data.permissions).toContain('favorites.manage');
    const { rows } = await db.query("SELECT last_login_at FROM users WHERE email = 'khach@moclam.local'");
    expect(rows[0].last_login_at).not.toBeNull();
  });

  test('email không phân biệt hoa thường', async () => {
    await request(app).post('/api/auth/login').send({ email: ' KHACH@MocLam.local ', password: PASSWORD }).expect(200);
  });

  test('401 chung cho sai mật khẩu và email không tồn tại (không lộ tài khoản)', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: 'khach@moclam.local', password: 'Saimatkhau1' }).expect(401);
    const none = await request(app).post('/api/auth/login').send({ email: 'khongco@moclam.local', password: PASSWORD }).expect(401);
    expect(wrong.body.error).toEqual(none.body.error);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('400 khi thiếu email hoặc mật khẩu', async () => {
    await request(app).post('/api/auth/login').send({ email: 'khach@moclam.local' }).expect(400);
    await request(app).post('/api/auth/login').send({}).expect(400);
  });

  test('tài khoản bị khóa: 403 khi mật khẩu đúng, 401 khi mật khẩu sai', async () => {
    await db.query("UPDATE users SET status = 'locked' WHERE email = 'khach@moclam.local'");
    const ok = await request(app).post('/api/auth/login').send({ email: 'khach@moclam.local', password: PASSWORD }).expect(403);
    expect(ok.body.error.code).toBe('ACCOUNT_LOCKED');
    await request(app).post('/api/auth/login').send({ email: 'khach@moclam.local', password: 'Saimatkhau1' }).expect(401);
  });

  test('GET /api/auth/me cần đăng nhập', async () => {
    await request(app).get('/api/auth/me').expect(401);
  });
});

describe('MB01-83 – Refresh Token', () => {
  const loginGuest = async () => (await request(app).post('/api/auth/login')
    .send({ email: 'khach@moclam.local', password: PASSWORD }).expect(200)).body.data;

  test('đổi token: cấp cặp mới, token cũ bị thu hồi', async () => {
    const first = await loginGuest();
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200);
    expect(res.body.data.refreshToken).not.toBe(first.refreshToken);
    expect(res.body.data.user.email).toBe('khach@moclam.local');
    const again = await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
    expect(again.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  test('dùng lại token đã thu hồi thì thu hồi cả phiên (nghi bị đánh cắp)', async () => {
    const first = await loginGuest();
    const second = (await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200)).body.data;
    await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
    await request(app).post('/api/auth/refresh').send({ refreshToken: second.refreshToken }).expect(401);
  });

  test('401 với token sai, thiếu, hoặc đã hết hạn', async () => {
    await request(app).post('/api/auth/refresh').send({ refreshToken: 'khong-ton-tai' }).expect(401);
    await request(app).post('/api/auth/refresh').send({}).expect(401);
    const first = await loginGuest();
    await db.query("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute' WHERE revoked_at IS NULL");
    await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
  });

  test('401 khi tài khoản bị khóa sau khi đã đăng nhập', async () => {
    const first = await loginGuest();
    await db.query("UPDATE users SET status = 'locked' WHERE email = 'khach@moclam.local'");
    await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
  });

  test('đăng xuất thu hồi phiên; gọi lại hoặc token lạ vẫn 200', async () => {
    const first = await loginGuest();
    await request(app).post('/api/auth/logout').send({ refreshToken: first.refreshToken }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
    await request(app).post('/api/auth/logout').send({ refreshToken: first.refreshToken }).expect(200);
    await request(app).post('/api/auth/logout').send({ refreshToken: 'la' }).expect(200);
    await request(app).post('/api/auth/logout').send({}).expect(200);
  });

  test('Refresh Token chỉ lưu dạng băm SHA-256, không lưu token gốc', async () => {
    const first = await loginGuest();
    const { rows } = await db.query('SELECT token_hash FROM refresh_tokens');
    expect(rows.map((r) => r.token_hash)).not.toContain(first.refreshToken);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash))).toBe(true);
  });
});

describe('MB01-83 – Quên và đặt lại mật khẩu', () => {
  test('forgot-password trả cùng một thông báo dù email có tồn tại hay không', async () => {
    const real = await request(app).post('/api/auth/forgot-password').send({ email: 'khach@moclam.local' }).expect(200);
    const fake = await request(app).post('/api/auth/forgot-password').send({ email: 'khongco@moclam.local' }).expect(200);
    expect(real.body).toEqual(fake.body);
    await request(app).post('/api/auth/forgot-password').send({ email: 'sai-dinh-dang' }).expect(400);
  });

  test('toàn bộ luồng: quên mật khẩu → link 30 phút → đặt lại → đăng nhập mật khẩu mới, phiên cũ bị thu hồi', async () => {
    await register({ ...validBody, email: 'test.auth.reset@example.com' }).expect(201);
    const session = (await request(app).post('/api/auth/login')
      .send({ email: 'test.auth.reset@example.com', password: validBody.password }).expect(200)).body.data;

    const { link } = await service.forgotPassword({ email: 'test.auth.reset@example.com' });
    const token = new URL(link).searchParams.get('token');
    const { rows } = await db.query("SELECT expires_at FROM user_tokens WHERE type = 'reset_password' ORDER BY id DESC LIMIT 1");
    const minutes = (rows[0].expires_at - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(28);
    expect(minutes).toBeLessThanOrEqual(30);

    await request(app).post('/api/auth/reset-password').send({ token, password: 'MatkhauMoi456' }).expect(200);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'MatkhauMoi789' }).expect(410); // dùng một lần
    await request(app).post('/api/auth/login').send({ email: 'test.auth.reset@example.com', password: validBody.password }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'test.auth.reset@example.com', password: 'MatkhauMoi456' }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
  });

  test('yêu cầu quên mật khẩu mới vô hiệu link cũ', async () => {
    await register({ ...validBody, email: 'test.auth.two@example.com' }).expect(201);
    const a = await service.forgotPassword({ email: 'test.auth.two@example.com' });
    const b = await service.forgotPassword({ email: 'test.auth.two@example.com' });
    const tokenOf = (l) => new URL(l).searchParams.get('token');
    await request(app).post('/api/auth/reset-password').send({ token: tokenOf(a.link), password: 'MatkhauMoi456' }).expect(410);
    await request(app).post('/api/auth/reset-password').send({ token: tokenOf(b.link), password: 'MatkhauMoi456' }).expect(200);
  });

  test('không tạo link cho tài khoản bị khóa hoặc chưa kích hoạt', async () => {
    await db.query("UPDATE users SET status = 'locked' WHERE email = 'khach@moclam.local'");
    expect((await service.forgotPassword({ email: 'khach@moclam.local' })).link).toBeNull();
  });
});
