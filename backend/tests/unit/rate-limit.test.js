const express = require('express');
const request = require('supertest');
const { createLimiters } = require('../../src/middlewares/rateLimit');
const { errorHandler } = require('../../src/middlewares/errorHandler');

// App nhỏ với giới hạn thấp để thử nhanh; "đăng nhập" trả 200 nếu mật khẩu đúng, 401 nếu sai
function buildApp(cfg = {}) {
  const limiters = createLimiters({ windowMs: 60000, global: 100, login: 3, authSensitive: 2, ...cfg });
  const app = express();
  app.use(limiters.global);
  app.use(express.json());
  app.post('/login', limiters.login, (req, res) => {
    if (req.body.password === 'dung') return res.json({ ok: true });
    return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS' } });
  });
  app.post('/register', limiters.authSensitive, (req, res) => res.status(201).json({ ok: true }));
  app.get('/ping', (req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  return app;
}

const login = (app, email, password) => request(app).post('/login').send({ email, password });

describe('MB01-89 – Rate Limiter', () => {
  test('chặn sau 3 lần đăng nhập sai: 429, đúng định dạng lỗi và có Retry-After', async () => {
    const app = buildApp();
    for (let i = 0; i < 3; i += 1) await login(app, 'a@x.com', 'sai').expect(401);
    const res = await login(app, 'a@x.com', 'sai').expect(429);
    expect(res.body.error).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(res.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  test('bị chặn rồi thì mật khẩu đúng cũng không đăng nhập được trong cửa sổ đó', async () => {
    const app = buildApp();
    for (let i = 0; i < 3; i += 1) await login(app, 'a@x.com', 'sai').expect(401);
    await login(app, 'a@x.com', 'dung').expect(429);
  });

  test('đăng nhập thành công không bị tính vào giới hạn', async () => {
    const app = buildApp();
    for (let i = 0; i < 10; i += 1) await login(app, 'a@x.com', 'dung').expect(200);
    await login(app, 'a@x.com', 'sai').expect(401);
  });

  test('đếm theo từng email: một tài khoản bị dò không chặn tài khoản khác cùng IP', async () => {
    const app = buildApp();
    for (let i = 0; i < 3; i += 1) await login(app, 'nan-nhan@x.com', 'sai').expect(401);
    await login(app, 'nan-nhan@x.com', 'sai').expect(429);
    await login(app, 'nguoi-khac@x.com', 'dung').expect(200);
  });

  test('email không phân biệt hoa thường và khoảng trắng thì vẫn dồn vào một bộ đếm', async () => {
    const app = buildApp();
    await login(app, 'A@X.com', 'sai').expect(401);
    await login(app, ' a@x.com ', 'sai').expect(401);
    await login(app, 'a@x.COM', 'sai').expect(401);
    await login(app, 'a@x.com', 'sai').expect(429);
  });

  test('đăng ký, quên mật khẩu... giới hạn theo IP', async () => {
    const app = buildApp();
    await request(app).post('/register').send({}).expect(201);
    await request(app).post('/register').send({}).expect(201);
    await request(app).post('/register').send({}).expect(429);
  });

  test('giới hạn chung cho mọi API và có header RateLimit', async () => {
    const app = buildApp({ global: 2 });
    const first = await request(app).get('/ping').expect(200);
    expect(first.headers.ratelimit).toBeDefined();
    expect(first.headers['ratelimit-policy']).toBeDefined();
    await request(app).get('/ping').expect(200);
    await request(app).get('/ping').expect(429);
  });
});
