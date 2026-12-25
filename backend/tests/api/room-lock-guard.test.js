const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, roomIds, clearBookings, addDays } = require('../helpers');

// MB01-101: CSDL không cho hai khóa giữ chồng ngày trên cùng một phòng (lớp chặn cuối, ngoài advisory lock của giỏ).
const IN = nextMonday(60);
const OUT = addDays(IN, 2);
const DOUBLE = 'saigon-balcony-double';

afterEach(clearBookings);
afterAll(() => db.pool.end());

const lock = (room, from, to, type = 'hold', minutes = 10) =>
  db.query(
    `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
    [room, from, to, type, minutes],
  );

describe('ràng buộc room_locks_no_overlap', () => {
  test('hai khóa giữ chồng ngày trên một phòng bị từ chối', async () => {
    const [room] = await roomIds(DOUBLE);
    await lock(room, IN, OUT);
    await expect(lock(room, addDays(IN, 1), addDays(OUT, 1))).rejects.toThrow(/room_locks_no_overlap/);
  });

  test('ngày nối tiếp, phòng khác và khóa bảo trì không bị chặn', async () => {
    const [a, b] = await roomIds(DOUBLE);
    await lock(a, IN, OUT);
    await lock(a, OUT, addDays(OUT, 2)); // trả phòng ngày nào thì ngày đó người sau nhận được
    await lock(b, IN, OUT);
    await lock(a, IN, OUT, 'maintenance');
  });

  test('khóa đã hết hạn chưa được dọn không cản khách sau giữ đúng phòng đó', async () => {
    const [first, ...others] = await roomIds(DOUBLE);
    for (const id of others) await lock(id, IN, OUT, 'maintenance');
    await lock(first, IN, OUT, 'hold', -1);
    const res = await request(app)
      .post('/api/carts')
      .send({ checkIn: IN, checkOut: OUT, rooms: [{ roomTypeSlug: DOUBLE, ratePlan: 'flexible' }] });
    expect(res.status).toBe(201);
    const { rows } = await db.query("SELECT room_id FROM room_locks WHERE lock_type = 'hold'");
    expect(rows).toEqual([{ room_id: first }]);
  });
});
