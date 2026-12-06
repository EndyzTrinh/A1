const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, roomIds, clearBookings, addDays, today } = require('../helpers');

afterEach(clearBookings);
afterAll(() => db.pool.end());

const MON = nextMonday();
const WED = addDays(MON, 2);

describe('MB01-85 – Danh mục hạng phòng', () => {
  test('GET /api/room-types trả 6 hạng phòng, giá "từ", sắp xếp giá tăng dần', async () => {
    const res = await request(app).get('/api/room-types').expect(200);
    expect(res.body.meta.total).toBe(6);
    expect(res.body.data[0]).toMatchObject({ slug: 'studio-gach-bong', priceFrom: 1600000, availability: null });
    const prices = res.body.data.map((r) => r.pricePerNight);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('ẩn hạng phòng is_visible = false', async () => {
    await db.query("UPDATE room_types SET is_visible = FALSE WHERE slug = 'studio-gach-bong'");
    try {
      const res = await request(app).get('/api/room-types').expect(200);
      expect(res.body.data.map((r) => r.slug)).not.toContain('studio-gach-bong');
      await request(app).get('/api/room-types/studio-gach-bong').expect(404);
    } finally {
      await db.query("UPDATE room_types SET is_visible = TRUE WHERE slug = 'studio-gach-bong'");
    }
  });

  test('chi tiết hạng phòng theo slug, kèm phòng trống khi có ngày', async () => {
    const res = await request(app).get(`/api/room-types/deluxe-lantern?checkin=${MON}&checkout=${WED}`).expect(200);
    expect(res.body.data).toMatchObject({
      name: 'Deluxe Lantern',
      capacity: { adults: 2, children: 1 },
      totalRooms: 5,
      availability: { availableRooms: 5, nights: 2, total: 4400000, soldOut: false },
    });
    expect(res.body.data.amenities.length).toBeGreaterThan(0);
  });

  test('phân trang', async () => {
    const res = await request(app).get('/api/room-types?pageSize=4&page=2').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ total: 6, totalPages: 2, page: 2 });
  });
});

describe('MB01-85 – Tìm phòng theo ngày và số khách (FR03.01, BR06, BR07, BR10)', () => {
  test('loại hạng phòng không đủ sức chứa', async () => {
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=3&children=1`).expect(200);
    expect(res.body.data.map((r) => r.slug).sort()).toEqual(['junior-suite-indochine', 'moc-lam-suite']);
  });

  test('số khách vượt mọi hạng phòng -> gợi ý đặt nhiều phòng', async () => {
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=6`).expect(200);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.meta.suggestions).toMatchObject({ type: 'multi_room', maxRoomsPerBooking: 3 });
  });

  test('trừ phòng có đơn đang chặn và khóa bảo trì, bỏ qua đơn đã hủy và khóa giữ đã hết hạn', async () => {
    const [r1, r2, r3, r4] = await roomIds('deluxe-lantern');
    const booking = async (status, roomId, checkIn, checkOut) => {
      const { rows } = await db.query(
        `INSERT INTO bookings (code, check_in, check_out, status) VALUES ($1, $2, $3, $4) RETURNING id`,
        [`T-${status}-${roomId}`, checkIn, checkOut, status],
      );
      await db.query(
        `INSERT INTO booking_details (booking_id, room_type_id, room_id)
         SELECT $1, room_type_id, id FROM rooms WHERE id = $2`, [rows[0].id, roomId],
      );
    };
    await booking('confirmed', r1, addDays(MON, 1), addDays(MON, 4)); // giao 1 đêm
    await booking('cancelled', r2, MON, WED); // không chặn
    await booking('pending_payment', r3, addDays(MON, -2), MON); // trả đúng ngày nhận -> không giao
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, reason) VALUES ($1, $2, $3, 'maintenance', 'Sửa điều hòa')`,
      [r3, MON, addDays(MON, 1)],
    );
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at) VALUES ($1, $2, $3, 'hold', now() - interval '1 minute')`,
      [r4, MON, WED],
    );

    const res = await request(app).get(`/api/room-types/deluxe-lantern?checkin=${MON}&checkout=${WED}`).expect(200);
    expect(res.body.data.availability.availableRooms).toBe(3); // 5 - r1 (đã xác nhận) - r3 (bảo trì)
  });

  test('khóa giữ phòng còn hạn (10 phút) cũng chặn', async () => {
    const ids = await roomIds('moc-lam-suite');
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at)
       SELECT unnest($1::int[]), $2::date, $3::date, 'hold', now() + interval '10 minutes'`,
      [ids, MON, WED],
    );
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=3&children=2`).expect(200);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.meta.suggestions.type).toBe('alternative_dates');
    // ±1..3 ngày, những khoảng không giao [MON, WED) còn phòng
    const dates = res.body.meta.suggestions.dates.map((d) => d.checkIn);
    expect(dates).toEqual(expect.arrayContaining([addDays(MON, 2), addDays(MON, -2), addDays(MON, 3)]));
    expect(dates).not.toContain(addDays(MON, 1));
  });

  test('includeSoldOut=true trả cả hạng hết phòng, xếp cuối', async () => {
    const ids = await roomIds('studio-gach-bong');
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, reason)
       SELECT unnest($1::int[]), $2::date, $3::date, 'maintenance', 'Bảo trì tầng 2'`, [ids, MON, WED],
    );
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&includeSoldOut=true`).expect(200);
    const last = res.body.data[res.body.data.length - 1];
    expect(last).toMatchObject({ slug: 'studio-gach-bong', availability: { soldOut: true, availableRooms: 0 } });
    expect(res.body.meta).toMatchObject({ matchedRoomTypes: 6, availableRoomTypes: 5 });

    const hidden = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}`).expect(200);
    expect(hidden.body.data.map((r) => r.slug)).not.toContain('studio-gach-bong');
  });

  test.each([
    ['ngày quá khứ', `checkin=${addDays(today(), -1)}&checkout=${addDays(today(), 1)}`, 'checkin'],
    ['thiếu ngày trả', `checkin=${MON}`, 'checkout'],
    ['quá 30 đêm', `checkin=${MON}&checkout=${addDays(MON, 31)}`, 'checkout'],
  ])('400 khi %s', async (_, qs, field) => {
    const res = await request(app).get(`/api/room-types?${qs}`).expect(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', details: { field } });
  });
});

describe('MB01-88 – Lọc phòng nâng cao (FR02.04)', () => {
  const slugs = (res) => res.body.data.map((r) => r.slug);

  test('view sông', async () => {
    const res = await request(app).get('/api/room-types?view=song').expect(200);
    expect(slugs(res).sort()).toEqual(['junior-suite-indochine', 'moc-lam-suite']);
  });

  test('bồn tắm lộ thiên và bồn tắm bất kỳ', async () => {
    expect(slugs(await request(app).get('/api/room-types?bathtub=lo-thien'))).toEqual(['moc-lam-suite']);
    expect(slugs(await request(app).get('/api/room-types?bathtub=true'))).toHaveLength(3);
  });

  test('ban công + giường King', async () => {
    const res = await request(app).get('/api/room-types?balcony=true&bed=king').expect(200);
    expect(slugs(res)).toEqual(['deluxe-balcony', 'junior-suite-indochine', 'moc-lam-suite']);
  });

  test('tiện nghi: phải có đủ mọi tiện nghi đã chọn', async () => {
    const res = await request(app).get('/api/room-types?amenities=may-pha-ca-phe,ao-choang').expect(200);
    expect(slugs(res)).toEqual(['premier-city-view', 'junior-suite-indochine', 'moc-lam-suite']);
    await request(app).get('/api/room-types?amenities=ho-boi').expect(400);
  });

  test('khoảng giá theo giá/đêm thực tế và sắp xếp diện tích', async () => {
    const res = await request(app).get('/api/room-types?minPrice=2000000&maxPrice=3500000&sort=area_desc').expect(200);
    expect(slugs(res)).toEqual(['premier-city-view', 'deluxe-balcony', 'deluxe-lantern']);
  });

  test('kết hợp lọc với tìm theo ngày', async () => {
    const res = await request(app)
      .get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=2&view=song&balcony=true&sort=price_desc`)
      .expect(200);
    expect(slugs(res)).toEqual(['moc-lam-suite', 'junior-suite-indochine']);
    expect(res.body.data[0].availability).toMatchObject({ availableRooms: 2, total: 5800000 * 2 });
  });

  test('GET /api/room-types/filters trả dữ liệu dựng bộ lọc', async () => {
    const res = await request(app).get('/api/room-types/filters').expect(200);
    expect(res.body.data.views.map((v) => v.code)).toEqual(['song', 'pho', 'noi-khu', 'san-thuong']);
    expect(res.body.data.amenities).toHaveLength(12);
    expect(res.body.data.priceRange).toEqual({ min: 1600000, max: 5800000 });
  });

  test('chặn SQL Injection qua tham số lọc', async () => {
    await request(app).get("/api/room-types?view=song';DROP TABLE rooms;--").expect(400);
    const res = await request(app).get("/api/room-types?amenities=wifi') OR 1=1 --").expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
