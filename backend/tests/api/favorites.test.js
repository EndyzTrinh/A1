process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../../src/app');
const { db, tokenFor } = require('../helpers');

let guest;
let receptionist;
let typeIds;
beforeAll(async () => {
  guest = await tokenFor('khach@moclam.local');
  receptionist = await tokenFor('letan@moclam.local');
  typeIds = (await db.query('SELECT id FROM room_types ORDER BY sort_order, id')).rows.map((r) => r.id);
});
afterAll(async () => {
  await db.query('DELETE FROM favorites');
  await db.pool.end();
});

describe('MB01-43 – Danh sách hạng phòng yêu thích (FR09.04)', () => {
  test('chưa đăng nhập 401; Lễ tân không có quyền 403', async () => {
    await request(app).get('/api/me/favorites').expect(401);
    await request(app).put(`/api/me/favorites/${typeIds[0]}`).set('Authorization', receptionist).expect(403);
  });

  test('lưu, lưu lại (idempotent), xem, bỏ yêu thích', async () => {
    await request(app).put(`/api/me/favorites/${typeIds[0]}`).set('Authorization', guest).expect(204);
    await request(app).put(`/api/me/favorites/${typeIds[0]}`).set('Authorization', guest).expect(204);
    await request(app).put(`/api/me/favorites/${typeIds[1]}`).set('Authorization', guest).expect(204);
    const list = await request(app).get('/api/me/favorites').set('Authorization', guest).expect(200);
    expect(list.body.meta.total).toBe(2);
    expect(list.body.data[0]).toMatchObject({ roomTypeId: typeIds[1] });
    expect(list.body.data[0]).toHaveProperty('slug');
    expect(list.body.data[0]).toHaveProperty('priceFrom');
    await request(app).delete(`/api/me/favorites/${typeIds[1]}`).set('Authorization', guest).expect(204);
    await request(app).delete(`/api/me/favorites/${typeIds[1]}`).set('Authorization', guest).expect(204);
    const again = await request(app).get('/api/me/favorites').set('Authorization', guest).expect(200);
    expect(again.body.data.map((f) => f.roomTypeId)).toEqual([typeIds[0]]);
  });

  test('hạng phòng không tồn tại 404, mã sai 400', async () => {
    await request(app).put('/api/me/favorites/99999').set('Authorization', guest).expect(404);
    await request(app).put('/api/me/favorites/abc').set('Authorization', guest).expect(400);
  });

  test('khách khác không thấy danh sách của khach@', async () => {
    await db.query("INSERT INTO users (email, full_name, password_hash, role_id, status) SELECT 'khach.fav2@moclam.local', 'Khách 2', 'x', id, 'active' FROM roles WHERE code = 'guest'");
    const other = await tokenFor('khach.fav2@moclam.local');
    const list = await request(app).get('/api/me/favorites').set('Authorization', other).expect(200);
    expect(list.body.data).toEqual([]);
  });
});
