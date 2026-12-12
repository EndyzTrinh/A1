const { db, nextMonday, roomIds, clearBookings, addDays } = require('../helpers');

// MB01-98: kiểm tra schema đặt phòng (ràng buộc, khóa ngoại, xóa theo đơn). Không qua API vì API đặt phòng làm ở MB01-100, 103, 104.
afterEach(clearBookings);
afterAll(() => db.pool.end());

const IN = nextMonday(30);
const OUT = addDays(IN, 3);
let seq = 0;

async function newBooking(fields = {}) {
  seq += 1;
  const cols = { code: `ML-0198-${String(seq).padStart(4, '0')}`, check_in: IN, check_out: OUT, status: 'holding', ...fields };
  const keys = Object.keys(cols);
  const { rows } = await db.query(
    `INSERT INTO bookings (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    keys.map((k) => cols[k]),
  );
  return rows[0];
}
const fails = (promise, pattern) => expect(promise).rejects.toThrow(pattern);

describe('MB01-98 – bookings', () => {
  test('đặt không cần tài khoản: lưu thông tin liên hệ, user_id để trống; số đêm tự tính', async () => {
    const b = await newBooking({ guest_name: 'Trần Thị Khách', guest_email: 'khach@example.com', guest_phone: '0901234567', special_requests: 'Tầng cao' });
    expect(b).toMatchObject({ user_id: null, guest_name: 'Trần Thị Khách', nights: 3, payment_status: 'unpaid', total_amount: 0 });
  });

  test('lưu đủ các khoản tiền và chụp lại tỷ lệ phí dịch vụ, VAT lúc đặt', async () => {
    const plan = (await db.query("SELECT id FROM rate_plans WHERE code = 'flexible'")).rows[0];
    const b = await newBooking({
      rate_plan_id: plan.id, room_subtotal: 4400000, addons_subtotal: 450000, promo_code: 'DIRECT10', discount_amount: 440000,
      service_fee_pct: 5, service_fee: 220500, vat_pct: 10, vat_amount: 441000, total_amount: 5071500,
    });
    expect(b).toMatchObject({ rate_plan_id: plan.id, promo_code: 'DIRECT10', total_amount: 5071500 });
    expect(Number(b.service_fee_pct)).toBe(5);
    expect(Number(b.vat_pct)).toBe(10);
    // Công thức dùng ở Figma: (4.400.000 + 450.000 - 440.000) × 1,15 = 5.071.500
    expect(Math.round((4400000 + 450000 - 440000) * 1.15)).toBe(5071500);
  });

  test('từ chối giá trị sai: tiền âm, số khách, phương thức và trạng thái thanh toán', async () => {
    await fails(newBooking({ total_amount: -1 }), /check/i);
    await fails(newBooking({ discount_amount: -5 }), /check/i);
    await fails(newBooking({ adults: 0 }), /check/i);
    await fails(newBooking({ payment_method: 'bitcoin' }), /check/i);
    await fails(newBooking({ payment_status: 'lung-tung' }), /check/i);
    await fails(newBooking({ check_out: IN }), /check/i);
  });

  test('đã thanh toán thì phải có thời điểm thanh toán', async () => {
    await fails(newBooking({ payment_status: 'paid' }), /bookings_paid_has_time/);
    const ok = await newBooking({ payment_status: 'paid', payment_method: 'vnpay', paid_at: new Date() });
    expect(ok.payment_status).toBe('paid');
  });

  test('mã đơn là duy nhất; rate_plan_id phải tồn tại', async () => {
    await newBooking({ code: 'ML-0198-9999' });
    await fails(newBooking({ code: 'ML-0198-9999' }), /duplicate|unique/i);
    await fails(newBooking({ rate_plan_id: 999999 }), /foreign key/i);
  });

  test('chỉ mục tra cứu đơn tồn tại', async () => {
    const { rows } = await db.query("SELECT indexname FROM pg_indexes WHERE tablename = 'bookings'");
    const names = rows.map((r) => r.indexname);
    expect(names).toEqual(expect.arrayContaining(['bookings_user', 'bookings_status_checkin', 'bookings_guest_email', 'bookings_hold_expiry']));
  });
});

describe('MB01-98 – booking_details', () => {
  test('lưu số khách, giá bình quân, tiền phòng và giá từng đêm (JSONB)', async () => {
    const b = await newBooking();
    const [room] = await roomIds('saigon-balcony-double');
    const nightly = [0, 1, 2].map((i) => ({ date: addDays(IN, i), price: 2100000 }));
    const { rows } = await db.query(
      `INSERT INTO booking_details (booking_id, room_type_id, room_id, adults, children, price_per_night, subtotal, nightly_prices)
       VALUES ($1, (SELECT room_type_id FROM rooms WHERE id = $2), $2, 2, 1, 2100000, 6300000, $3) RETURNING *`,
      [b.id, room, JSON.stringify(nightly)],
    );
    expect(rows[0]).toMatchObject({ adults: 2, children: 1, price_per_night: 2100000, subtotal: 6300000 });
    expect(rows[0].nightly_prices).toHaveLength(3);
    expect(rows[0].nightly_prices[0]).toEqual({ date: IN, price: 2100000 });
  });

  test('cột mới có giá trị mặc định nên cách chèn cũ vẫn chạy; xóa đơn thì xóa chi tiết', async () => {
    const b = await newBooking();
    const [room] = await roomIds('saigon-balcony-double');
    const { rows } = await db.query(
      `INSERT INTO booking_details (booking_id, room_type_id, room_id)
       VALUES ($1, (SELECT room_type_id FROM rooms WHERE id = $2), $2) RETURNING adults, children, price_per_night`,
      [b.id, room],
    );
    expect(rows[0]).toEqual({ adults: 1, children: 0, price_per_night: 0 });
    await db.query('DELETE FROM bookings WHERE id = $1', [b.id]);
    expect((await db.query('SELECT 1 FROM booking_details WHERE booking_id = $1', [b.id])).rowCount).toBe(0);
  });

  test('từ chối số khách không hợp lệ', async () => {
    const b = await newBooking();
    const [room] = await roomIds('saigon-balcony-double');
    await fails(db.query(
      'INSERT INTO booking_details (booking_id, room_type_id, room_id, adults) VALUES ($1, (SELECT room_type_id FROM rooms WHERE id = $2), $2, 0)',
      [b.id, room],
    ), /check/i);
  });
});

describe('MB01-98 – booking_addons', () => {
  const addon = async (code) => (await db.query('SELECT id, price FROM addons WHERE code = $1', [code])).rows[0];

  test('lưu dịch vụ thêm với đơn giá tại thời điểm đặt; mặc định trạng thái confirmed', async () => {
    const b = await newBooking();
    const a = await addon('airport_pickup');
    const { rows } = await db.query(
      'INSERT INTO booking_addons (booking_id, addon_id, quantity, unit_price, total_price) VALUES ($1, $2, 2, $3, $4) RETURNING *',
      [b.id, a.id, a.price, a.price * 2],
    );
    expect(rows[0]).toMatchObject({ quantity: 2, status: 'confirmed', total_price: a.price * 2 });
  });

  test('dịch vụ cần xác nhận (Trả phòng muộn) ghi trạng thái chờ xác nhận', async () => {
    const b = await newBooking();
    const a = await addon('late_checkout');
    expect(a).toBeDefined();
    const { rows } = await db.query(
      "INSERT INTO booking_addons (booking_id, addon_id, unit_price, total_price, status, note) VALUES ($1, $2, 0, 0, 'pending_confirmation', 'Muốn trả phòng 16:00') RETURNING status",
      [b.id, a.id],
    );
    expect(rows[0].status).toBe('pending_confirmation');
  });

  test('một dịch vụ chỉ xuất hiện một lần trong đơn; số lượng ≥ 1; trạng thái hợp lệ; addon phải tồn tại', async () => {
    const b = await newBooking();
    const a = await addon('airport_pickup');
    const ins = (qty, status = 'confirmed', addonId = a.id) => db.query(
      'INSERT INTO booking_addons (booking_id, addon_id, quantity, unit_price, total_price, status) VALUES ($1, $2, $3, 0, 0, $4)',
      [b.id, addonId, qty, status],
    );
    await fails(ins(0), /check/i);
    await fails(ins(1, 'la'), /check/i);
    await fails(ins(1, 'confirmed', 999999), /foreign key/i);
    await ins(1);
    await fails(ins(1), /duplicate|unique/i);
  });

  test('xóa đơn thì xóa dịch vụ đã chọn', async () => {
    const b = await newBooking();
    const a = await addon('airport_pickup');
    await db.query('INSERT INTO booking_addons (booking_id, addon_id, unit_price, total_price) VALUES ($1, $2, 0, 0)', [b.id, a.id]);
    await db.query('DELETE FROM bookings WHERE id = $1', [b.id]);
    expect((await db.query('SELECT 1 FROM booking_addons WHERE booking_id = $1', [b.id])).rowCount).toBe(0);
  });
});

describe('MB01-98 – room_locks gắn với đơn', () => {
  test('khóa giữ phòng 10 phút gắn với đơn, xóa đơn thì nhả khóa', async () => {
    const b = await newBooking();
    const [room] = await roomIds('saigon-balcony-double');
    await db.query(
      "INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at, booking_id) VALUES ($1, $2, $3, 'hold', now() + interval '10 minutes', $4)",
      [room, IN, OUT, b.id],
    );
    expect((await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [b.id])).rowCount).toBe(1);
    await db.query('DELETE FROM bookings WHERE id = $1', [b.id]);
    expect((await db.query('SELECT 1 FROM room_locks WHERE booking_id = $1', [b.id])).rowCount).toBe(0);
  });

  test('khóa bảo trì không cần đơn; khóa hold vẫn bắt buộc expires_at; booking_id phải tồn tại', async () => {
    const [room] = await roomIds('saigon-balcony-double');
    await db.query("INSERT INTO room_locks (room_id, start_date, end_date, lock_type, reason) VALUES ($1, $2, $3, 'maintenance', 'Sửa điều hòa')", [room, IN, OUT]);
    await fails(db.query("INSERT INTO room_locks (room_id, start_date, end_date, lock_type) VALUES ($1, $2, $3, 'hold')", [room, IN, OUT]), /check/i);
    await fails(db.query(
      "INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at, booking_id) VALUES ($1, $2, $3, 'hold', now(), 999999)", [room, IN, OUT],
    ), /foreign key/i);
  });
});
