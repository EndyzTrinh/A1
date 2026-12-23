const { cancelBlockedReason, cancellationQuote } = require('../../src/utils/cancellation');

// MB01-116: BR18. Đơn B07, B08 và TB17, TB18 lấy từ bộ dữ liệu kiểm thử MB01-79.
const at = (s) => new Date(`${s}+07:00`);
const room = (prices, plan = {}) => ({
  refundable: true, free_cancel_hours: 48, subtotal: prices.reduce((a, b) => a + b, 0), nightly_prices: prices.map((price) => ({ price })), ...plan,
});
const NON_REF = { refundable: false, free_cancel_hours: null };
const booking = (details, fields = {}) => {
  const roomSubtotal = details.reduce((s, d) => s + d.subtotal, 0);
  const taxable = roomSubtotal + (fields.addons_subtotal ?? 0) - (fields.discount_amount ?? 0);
  const fee = Math.round(taxable * 0.05);
  return {
    status: 'confirmed', payment_status: 'paid', check_in: '2027-01-29', details, room_subtotal: roomSubtotal, addons_subtotal: 0, discount_amount: 0,
    service_fee_pct: 5, vat_pct: 10, total_amount: taxable + fee + Math.round((taxable + fee) * 0.1), ...fields,
  };
};
const B08 = booking([room([4086000, 4086000])]);
const EARLY = at('2027-01-20T10:00:00');
const LATE = at('2027-01-28T10:00:00');

describe('cancellationQuote', () => {
  test('TB17: đúng 48 giờ và 48 giờ 01 phút hoàn 100%, 47 giờ 59 phút thu đêm đầu gồm phí và VAT (đơn B08)', () => {
    expect(B08.total_amount).toBe(9438660);
    for (const now of ['2027-01-27T13:59:00', '2027-01-27T14:00:00']) {
      expect(cancellationQuote(B08, { now: at(now) })).toMatchObject({ policy: 'free', cancelFee: 0, refundAmount: 9438660 });
    }
    expect(cancellationQuote(B08, { now: at('2027-01-27T14:01:00') })).toMatchObject({ policy: 'late_fee', cancelFee: 4719330, refundAmount: 4719330 });
    expect(cancellationQuote(B08, { now: LATE }).freeCancelUntil).toBe(at('2027-01-27T14:00:00').toISOString());
  });

  test('giờ nhận phòng lấy theo cấu hình', () => {
    expect(cancellationQuote(B08, { checkInTime: '15:00', now: at('2027-01-27T14:30:00') }).policy).toBe('free');
  });

  test('gói Không hoàn hủy: không hoàn dù hủy sớm, kể cả dịch vụ thêm', () => {
    const b = booking([room([2000000, 2000000], NON_REF)], { addons_subtotal: 450000 });
    expect(cancellationQuote(b, { now: EARLY })).toMatchObject({ policy: 'non_refundable', refundAmount: 0, cancelFee: b.total_amount, freeCancelUntil: null });
  });

  test('dịch vụ thêm: hoàn đủ khi hủy sớm, không hoàn khi hủy trong 48 giờ', () => {
    const b = booking([room([2000000, 2000000])], { addons_subtotal: 450000 });
    expect(cancellationQuote(b, { now: EARLY }).refundAmount).toBe(b.total_amount);
    expect(cancellationQuote(b, { now: LATE })).toMatchObject({ cancelFee: 2829750, refundAmount: b.total_amount - 2829750 }); // 2.450.000 × 1,155
  });

  test('đơn có mã giảm 10%: phí đêm đầu cũng giảm 10%; đơn 1 đêm không bị thu quá số đã trả', () => {
    const two = booking([room([2000000, 2000000])], { discount_amount: 400000 });
    expect(cancellationQuote(two, { now: LATE }).cancelFee).toBe(2079000); // 1.800.000 × 1,155
    const one = booking([room([2000000])], { discount_amount: 200000 });
    expect(cancellationQuote(one, { now: LATE })).toMatchObject({ cancelFee: one.total_amount, refundAmount: 0 });
  });

  test('đơn nhiều phòng, gói khác nhau: mỗi phòng tính theo gói của phòng đó', () => {
    const b = booking([room([2000000, 2000000]), room([1700000, 1700000], NON_REF)]);
    expect(cancellationQuote(b, { now: EARLY })).toMatchObject({ policy: 'partly_non_refundable', cancelFee: 3927000 }); // 3.400.000 × 1,155
    expect(cancellationQuote(b, { now: LATE })).toMatchObject({ policy: 'late_fee', cancelFee: 6237000 }); // + 2.000.000 × 1,155
  });

  test('chưa trả tiền: không có tiền hoàn; trả tại khách sạn hủy trễ vẫn ghi phí đêm đầu; chờ thanh toán không phí', () => {
    const b = booking([room([2000000, 2000000])], { payment_status: 'unpaid', addons_subtotal: 450000 });
    expect(cancellationQuote(b, { now: LATE })).toMatchObject({ paidAmount: 0, cancelFee: 2310000, refundAmount: 0 });
    expect(cancellationQuote(b, { now: EARLY })).toMatchObject({ cancelFee: 0, refundAmount: 0 });
    expect(cancellationQuote({ ...b, status: 'pending_payment' }, { now: LATE })).toMatchObject({ policy: 'free', cancelFee: 0 });
  });
});

describe('cancelBlockedReason', () => {
  test('TB18: chỉ hủy được đơn chờ thanh toán còn hạn hoặc đã xác nhận', () => {
    expect(cancelBlockedReason(B08, EARLY)).toBeNull();
    expect(cancelBlockedReason({ ...B08, status: 'pending_payment', hold_expires_at: at('2027-01-20T10:05:00') }, EARLY)).toBeNull();
    expect(cancelBlockedReason({ ...B08, status: 'pending_payment', hold_expires_at: at('2027-01-20T09:59:00') }, EARLY)).toMatch(/hiệu lực/);
    for (const status of ['checked_in', 'completed', 'cancelled', 'expired', 'no_show']) {
      expect(cancelBlockedReason({ ...B08, status }, EARLY)).not.toBeNull();
    }
  });

  test('trong ngày nhận phòng còn hủy được, sang ngày hôm sau thì không (giờ Việt Nam)', () => {
    expect(cancelBlockedReason(B08, at('2027-01-29T23:59:00'))).toBeNull();
    expect(cancelBlockedReason(B08, at('2027-01-30T00:00:00'))).toMatch(/lễ tân/);
  });
});
