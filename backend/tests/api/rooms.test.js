const request = require('supertest');
const app = require('../../src/app');
const { db, nextMonday, roomIds, clearBookings, addDays, today, weekdayPrice } = require('../helpers');

afterEach(clearBookings);
afterAll(() => db.pool.end());

const MON = nextMonday();
const WED = addDays(MON, 2);

describe('MB01-85 – Danh mục hạng phòng', () => {
  test('GET /api/room-types trả 10 hạng phòng (MB01-82), giá "từ", sắp xếp giá tăng dần', async () => {
    const res = await request(app).get('/api/room-types').expect(200);
    expect(res.body.meta.total).toBe(10);
    expect(res.body.data[0]).toMatchObject({ slug: 'dong-khoi-balcony-double', priceFrom: 1800000, availability: null });
    const prices = res.body.data.map((r) => r.pricePerNight);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('ẩn hạng phòng is_visible = false', async () => {
    await db.query("UPDATE room_types SET is_visible = FALSE WHERE slug = 'dong-khoi-balcony-double'");
    try {
      const res = await request(app).get('/api/room-types').expect(200);
      expect(res.body.data.map((r) => r.slug)).not.toContain('dong-khoi-balcony-double');
      await request(app).get('/api/room-types/dong-khoi-balcony-double').expect(404);
    } finally {
      await db.query("UPDATE room_types SET is_visible = TRUE WHERE slug = 'dong-khoi-balcony-double'");
    }
  });

  test('chi tiết hạng phòng theo slug, kèm phòng trống khi có ngày', async () => {
    const res = await request(app).get(`/api/room-types/saigon-balcony-double?checkin=${MON}&checkout=${WED}`).expect(200);
    expect(res.body.data).toMatchObject({
      name: 'Phòng Đôi Ban Công Sài Gòn',
      capacity: { adults: 2, children: 1 },
      totalRooms: 7,
      availability: { availableRooms: 7, nights: 2, soldOut: false },
    });
    // MB01-104: giá theo mùa của từng đêm (đêm thứ Hai, thứ Ba không phụ thu cuối tuần)
    const expected = (await weekdayPrice(2100000, MON)) + (await weekdayPrice(2100000, addDays(MON, 1)));
    expect(res.body.data.availability.total).toBe(expected);
    expect(res.body.data.amenities.length).toBeGreaterThan(0);
  });

  test('phân trang', async () => {
    const res = await request(app).get('/api/room-types?pageSize=4&page=3').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ total: 10, totalPages: 3, page: 3 });
  });
});

describe('MB01-85 – Tìm phòng theo ngày và số khách (FR03.01, BR06, BR07, BR10)', () => {
  test('loại hạng phòng không đủ sức chứa', async () => {
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=3&children=1`).expect(200);
    expect(res.body.data.map((r) => r.slug)).toEqual(['family-two-double']);
  });

  test('số khách vượt mọi hạng phòng -> gợi ý đặt nhiều phòng', async () => {
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=6`).expect(200);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.meta.suggestions).toMatchObject({ type: 'multi_room', maxRoomsPerBooking: 3 });
  });

  test('trừ phòng có đơn đang chặn và khóa bảo trì, bỏ qua đơn đã hủy và khóa giữ đã hết hạn', async () => {
    const [r1, r2, r3, r4] = await roomIds('saigon-balcony-double');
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

    const res = await request(app).get(`/api/room-types/saigon-balcony-double?checkin=${MON}&checkout=${WED}`).expect(200);
    expect(res.body.data.availability.availableRooms).toBe(5); // 7 - r1 (đã xác nhận) - r3 (bảo trì)
  });

  test('khóa giữ phòng còn hạn (10 phút) cũng chặn', async () => {
    const ids = await roomIds('family-two-double');
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at)
       SELECT unnest($1::int[]), $2::date, $3::date, 'hold', now() + interval '10 minutes'`,
      [ids, MON, WED],
    );
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=4`).expect(200);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.meta.suggestions.type).toBe('alternative_dates');
    // ±1..3 ngày, những khoảng không giao [MON, WED) còn phòng
    const dates = res.body.meta.suggestions.dates.map((d) => d.checkIn);
    expect(dates).toEqual(expect.arrayContaining([addDays(MON, 2), addDays(MON, -2), addDays(MON, 3)]));
    expect(dates).not.toContain(addDays(MON, 1));
  });

  test('includeSoldOut=true trả cả hạng hết phòng, xếp cuối', async () => {
    const ids = await roomIds('dong-khoi-balcony-double');
    await db.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, reason)
       SELECT unnest($1::int[]), $2::date, $3::date, 'maintenance', 'Bảo trì ban công'`, [ids, MON, WED],
    );
    const res = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&includeSoldOut=true&pageSize=20`).expect(200);
    const last = res.body.data[res.body.data.length - 1];
    expect(last).toMatchObject({ slug: 'dong-khoi-balcony-double', availability: { soldOut: true, availableRooms: 0 } });
    expect(res.body.meta).toMatchObject({ matchedRoomTypes: 10, availableRoomTypes: 9 });

    const hidden = await request(app).get(`/api/room-types?checkin=${MON}&checkout=${WED}&pageSize=20`).expect(200);
    expect(hidden.body.data.map((r) => r.slug)).not.toContain('dong-khoi-balcony-double');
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
    expect(slugs(res)).toEqual(['saigon-balcony-double', 'saigon-balcony-twin']);
  });

  test('bồn tắm lộ thiên và bồn tắm bất kỳ', async () => {
    expect(slugs(await request(app).get('/api/room-types?bathtub=lo-thien'))).toEqual([]);
    const any = await request(app).get('/api/room-types?bathtub=true');
    expect(any.body.meta.total).toBe(10); // mọi phòng có bồn tắm sục
  });

  test('ban công + giường King', async () => {
    const res = await request(app).get('/api/room-types?balcony=true&bed=king').expect(200);
    expect(slugs(res)).toEqual(
      ['verdant-calm-balcony-double', 'serene-corner-balcony-double', 'saigon-signature-balcony', 'moc-lam-suite'],
    );
  });

  test('tiện nghi: phải có đủ mọi tiện nghi đã chọn', async () => {
    const res = await request(app).get('/api/room-types?amenities=ban-lam-viec,ao-choang').expect(200);
    expect(slugs(res)).toEqual(['saigon-signature-balcony', 'moc-lam-suite']);
    await request(app).get('/api/room-types?amenities=ho-boi').expect(400);
  });

  test('khoảng giá theo giá/đêm thực tế và sắp xếp diện tích', async () => {
    const res = await request(app).get('/api/room-types?minPrice=1900000&maxPrice=2300000&sort=area_desc').expect(200);
    expect(slugs(res)).toEqual(
      ['verdant-calm-balcony-double', 'dong-khoi-balcony-twin', 'saigon-balcony-double', 'saigon-balcony-twin'],
    );
  });

  test('kết hợp lọc với tìm theo ngày', async () => {
    const res = await request(app)
      .get(`/api/room-types?checkin=${MON}&checkout=${WED}&adults=2&view=song&balcony=true&sort=price_desc`)
      .expect(200);
    expect(slugs(res)).toEqual(['saigon-balcony-twin', 'saigon-balcony-double']);
    const expected = (await weekdayPrice(2200000, MON)) + (await weekdayPrice(2200000, addDays(MON, 1)));
    expect(res.body.data[0].availability).toMatchObject({ availableRooms: 5, total: expected });
  });

  test('GET /api/room-types/filters trả dữ liệu dựng bộ lọc', async () => {
    const res = await request(app).get('/api/room-types/filters').expect(200);
    expect(res.body.data.views.map((v) => v.code)).toEqual(['song', 'pho', 'noi-khu', 'san-thuong']);
    expect(res.body.data.amenities).toHaveLength(12);
    expect(res.body.data.priceRange).toEqual({ min: 1800000, max: 5000000 });
  });

  test('chặn SQL Injection qua tham số lọc', async () => {
    await request(app).get("/api/room-types?view=song';DROP TABLE rooms;--").expect(400);
    const res = await request(app).get("/api/room-types?amenities=wifi') OR 1=1 --").expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
