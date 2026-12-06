const { isValidDate, addDays, diffDays, eachNight, todayIn } = require('../../src/utils/dates');
const { quoteStay } = require('../../src/utils/pricing');

describe('utils/dates', () => {
  test('kiểm tra định dạng ngày', () => {
    expect(isValidDate('2026-12-20')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('20/12/2026')).toBe(false);
  });

  test('cộng ngày và đếm số đêm qua tháng, năm', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3);
    expect(eachNight('2026-12-30', '2027-01-01')).toEqual(['2026-12-30', '2026-12-31']);
  });

  test('ngày hôm nay theo giờ Việt Nam', () => {
    // 18:30 UTC ngày 06/12 = 01:30 ngày 07/12 giờ Việt Nam
    expect(todayIn('Asia/Ho_Chi_Minh', new Date('2026-12-06T18:30:00Z'))).toBe('2026-12-07');
  });
});

describe('utils/pricing – BR11 phụ thu cuối tuần', () => {
  const deluxe = { base_price: 2200000, weekend_surcharge_pct: 10 };

  test('đêm thường tính giá cơ bản', () => {
    // 2027-01-11 là thứ Hai
    const q = quoteStay(deluxe, '2027-01-11', '2027-01-13');
    expect(q.nights).toBe(2);
    expect(q.total).toBe(4400000);
    expect(q.averagePerNight).toBe(2200000);
  });

  test('đêm thứ Sáu, thứ Bảy cộng phụ thu %', () => {
    // Thứ Năm 14/01 -> Chủ nhật 17/01: đêm T5 thường, T6 + T7 phụ thu
    const q = quoteStay(deluxe, '2027-01-14', '2027-01-17');
    expect(q.nightly.map((n) => n.isWeekend)).toEqual([false, true, true]);
    expect(q.total).toBe(2200000 + 2420000 * 2);
  });
});
