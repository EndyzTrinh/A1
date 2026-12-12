const request = require('supertest');
const app = require('../../src/app');
const { db } = require('../helpers');

afterAll(() => db.pool.end());

describe('MB01-89 – Header bảo mật (Helmet)', () => {
  test('có các header chống nhúng khung, đoán MIME, lộ Referer; không lộ công nghệ', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['strict-transport-security']).toBeUndefined(); // chỉ bật ở production
    expect(res.headers['x-request-id']).toBeDefined();
  });

  test('có header RateLimit trên mọi API', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.headers.ratelimit).toBeDefined();
  });
});

describe('MB01-89 – CORS', () => {
  const ALLOWED = 'http://localhost:3000';

  test('miền được phép nhận header CORS, miền lạ thì không', async () => {
    const ok = await request(app).get('/api/health').set('Origin', ALLOWED).expect(200);
    expect(ok.headers['access-control-allow-origin']).toBe(ALLOWED);
    const bad = await request(app).get('/api/health').set('Origin', 'https://trang-la.example').expect(200);
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('preflight: chỉ cho các phương thức và header cần dùng, cache 10 phút', async () => {
    const res = await request(app).options('/api/admin/users')
      .set('Origin', ALLOWED).set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type').expect(204);
    expect(res.headers['access-control-allow-methods']).toContain('POST');
    expect(res.headers['access-control-allow-methods']).not.toContain('TRACE');
    expect(res.headers['access-control-allow-headers'].toLowerCase()).toContain('authorization');
    expect(res.headers['access-control-max-age']).toBe('600');
  });

  test('cho phép trình duyệt đọc X-Request-Id và Retry-After', async () => {
    const res = await request(app).get('/api/health').set('Origin', ALLOWED);
    expect(res.headers['access-control-expose-headers']).toMatch(/X-Request-Id/);
    expect(res.headers['access-control-expose-headers']).toMatch(/Retry-After/);
  });
});
