const { db, nextMonday, clearBookings, addDays } = require('../helpers');

// MB01-111: ràng buộc của payments, transactions, promotions, booking_promotions và dữ liệu mã ưu đãi mẫu.
afterEach(async () => {
  await clearBookings();
  await db.query("DELETE FROM promotions WHERE code LIKE 'TEST%'");
});
afterAll(() => db.pool.end());

const IN = nextMonday(30);
let seq = 0;

async function insert(table, cols) {
  const keys = Object.keys(cols);
  const { rows } = await db.query(
    `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(cols),
  );
  return rows[0];
}
const newBooking = () => {
  seq += 1;
  return insert('bookings', { code: `ML-0111-${String(seq).padStart(4, '0')}`, check_in: IN, check_out: addDays(IN, 2), status: 'pending_payment' });
};
const newPayment = (booking, fields = {}) => {
  seq += 1;
  return insert('payments', { booking_id: booking.id, provider: 'vnpay', txn_ref: `${booking.code}-${seq}`, amount: 1000000, ...fields });
};
const newPromo = (fields = {}) =>
  insert('promotions', {
    code: 'TEST10', title_vi: 'Mã thử', discount_type: 'percent', discount_value: 10, max_discount: 500000,
    starts_at: '2026-12-01T00:00:00+07:00', ends_at: '2027-12-31T23:59:59+07:00', ...fields,
  });
const fails = (promise, pattern) => expect(promise).rejects.toThrow(pattern);

describe('MB01-111 – payments, transactions', () => {
  test('một đơn thử thanh toán nhiều lần nhưng chỉ một lần thành công (BR16)', async () => {
    const b = await newBooking();
    expect(await newPayment(b, { status: 'failed' })).toMatchObject({ amount: 1000000, status: 'failed' });
    await newPayment(b, { status: 'paid', paid_at: new Date() });
    await fails(newPayment(b, { status: 'paid', paid_at: new Date() }), /payments_one_paid/);
  });

  test('từ chối cổng lạ, số tiền 0, đã trả mà thiếu thời điểm, trùng mã gửi cổng', async () => {
    const b = await newBooking();
    await fails(newPayment(b, { provider: 'paypal' }), /check/i);
    await fails(newPayment(b, { amount: 0 }), /check/i);
    await fails(newPayment(b, { status: 'paid' }), /payments_paid_has_time/);
    await newPayment(b, { txn_ref: 'TRUNG-1' });
    await fails(newPayment(b, { txn_ref: 'TRUNG-1' }), /unique/i);
  });

  test('giao dịch lưu nguyên văn dữ liệu cổng; hoàn tiền phải có số tiền', async () => {
    const p = await newPayment(await newBooking());
    const ipn = await insert('transactions', { payment_id: p.id, kind: 'ipn', payload: { vnp_ResponseCode: '00' }, signature_valid: true });
    expect(ipn).toMatchObject({ status: 'done', payload: { vnp_ResponseCode: '00' } });
    await fails(insert('transactions', { payment_id: p.id, kind: 'refund', status: 'pending' }), /transactions_refund_amount/);
  });

  test('không xóa được đơn đã có thanh toán', async () => {
    const b = await newBooking();
    await newPayment(b);
    await fails(db.query('DELETE FROM bookings WHERE id = $1', [b.id]), /foreign key/i);
  });
});

describe('MB01-111 – promotions, booking_promotions', () => {
  test('mã phải là 4–20 ký tự A–Z, 0–9 viết hoa và không trùng', async () => {
    await fails(newPromo({ code: 'test10' }), /check/i);
    await fails(newPromo({ code: 'AB1' }), /check/i);
    await newPromo();
    await fails(newPromo(), /unique/i);
  });

  test('giảm % phải có trần và không quá 100; ngày kết thúc sau ngày bắt đầu; quà tặng phải có mô tả', async () => {
    await fails(newPromo({ max_discount: null }), /promotions_percent/);
    await fails(newPromo({ discount_value: 101 }), /promotions_percent/);
    await fails(newPromo({ discount_type: 'amount', discount_value: null }), /promotions_value/);
    await fails(newPromo({ ends_at: '2026-11-30T00:00:00+07:00' }), /promotions_period/);
    await fails(newPromo({ discount_type: 'gift', discount_value: null }), /promotions_gift/);
  });

  test('mỗi đơn chỉ gắn một mã; xóa đơn thì xóa dòng gắn mã', async () => {
    const promo = await newPromo();
    const b = await newBooking();
    await insert('booking_promotions', { booking_id: b.id, promotion_id: promo.id });
    await fails(insert('booking_promotions', { booking_id: b.id, promotion_id: promo.id }), /unique/i);
    await db.query('DELETE FROM bookings WHERE id = $1', [b.id]);
    expect((await db.query('SELECT 1 FROM booking_promotions WHERE booking_id = $1', [b.id])).rowCount).toBe(0);
  });

  test('dữ liệu mẫu khớp danh mục đã duyệt ở MB01-112', async () => {
    const { rows } = await db.query(
      `SELECT code, discount_type, discount_value, max_discount, min_order_amount, min_nights, usage_limit, per_user_limit,
              stay_season_codes, excluded_season_codes, cardinality(room_type_ids) AS room_types,
              to_char(ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS ends_on
         FROM promotions ORDER BY code`,
    );
    expect(rows).toEqual([
      expect.objectContaining({ code: 'DIRECT10', discount_type: 'percent', discount_value: 10, max_discount: 2000000, usage_limit: 100, per_user_limit: 2, ends_on: '2027-03-31' }),
      expect.objectContaining({ code: 'LOVE', discount_type: 'gift', min_nights: 2, usage_limit: 30, per_user_limit: 1, room_types: 7, ends_on: '2027-12-31' }),
      expect.objectContaining({ code: 'LOWSEASON300', discount_type: 'amount', discount_value: 300000, min_order_amount: 3000000, usage_limit: 200, stay_season_codes: ['low'], ends_on: '2027-10-31' }),
      expect.objectContaining({ code: 'STAY3', discount_type: 'free_night', min_nights: 3, usage_limit: 50, per_user_limit: 1, excluded_season_codes: ['holiday'], ends_on: '2027-12-31' }),
    ]);
  });
});
