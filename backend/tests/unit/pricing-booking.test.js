const { quoteStay, priceRoom, priceAddon, addonLimit, applyRatePlan, totals } = require('../../src/utils/pricing');
const { addDays } = require('../../src/utils/dates');

// MB01-104: kiểm tra công thức tính tiền bằng đơn mẫu B01 – B13 của Bộ dữ liệu kiểm thử MB01-79
// (VAT 10% cho mọi đơn theo PM chốt 11/12/2026). Lịch mùa, gói giá, add-on chép từ seed PR #10.

const PERIODS = [
  ['high', 20, '2026-12-01', '2026-12-23'],
  ['holiday', 40, '2026-12-24', '2027-01-01'],
  ['high', 20, '2027-01-02', '2027-02-02'],
  ['holiday', 40, '2027-02-03', '2027-02-14'],
  ['high', 20, '2027-02-15', '2027-03-31'],
  ['low', 0, '2027-04-01', '2027-04-28'],
  ['holiday', 40, '2027-04-29', '2027-05-03'],
  ['low', 0, '2027-05-04', '2027-08-28'],
];

function calendarFor(checkIn, checkOut) {
  const seasons = new Map();
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) {
    const p = PERIODS.find(([, , from, to]) => d >= from && d <= to);
    if (p) seasons.set(d, { code: p[0], adjustPct: p[1] });
  }
  return { seasons, overrides: new Map() };
}

const ROOM = {
  'dong-khoi-balcony-double': 1800000,
  'dong-khoi-balcony-twin': 1900000,
  'saigon-balcony-double': 2100000,
  'saigon-balcony-twin': 2200000,
  'verdant-calm-balcony-double': 2300000,
  'serene-corner-balcony-double': 2600000,
  'serene-corner-balcony-twin': 2700000,
  'saigon-signature-balcony': 3100000,
  'family-two-double': 3300000,
  'moc-lam-suite': 5000000,
};
const PLAN = {
  flexible: { adjust_type: 'amount', adjust_value: 0 },
  breakfast: { adjust_type: 'amount', adjust_value: 360000 },
  non_refundable: { adjust_type: 'percent', adjust_value: -15 },
};
const ADDON = {
  airport_pickup: { price: 450000, unit: 'per_unit', max_quantity: 2, limit_scope: 'per_booking' },
  extra_breakfast: { price: 180000, unit: 'per_person_night', max_quantity: 4, limit_scope: 'per_room' },
  spa_60: { price: 650000, unit: 'per_unit', max_quantity: 4, limit_scope: 'per_booking' },
  decoration: { price: 500000, unit: 'per_booking', max_quantity: 1, limit_scope: 'per_booking' },
  late_checkout: { price: 0, unit: 'per_booking', max_quantity: 1, limit_scope: 'per_booking', price_on_request: true },
};

function priceOrder({ slug, checkIn, checkOut, plan = 'flexible', rooms = 1, addons = {}, discountPct = 0 }) {
  const rt = { base_price: ROOM[slug], weekend_surcharge_pct: 15 };
  const room = priceRoom(rt, checkIn, checkOut, PLAN[plan], calendarFor(checkIn, checkOut));
  const roomSubtotal = room.subtotal * rooms;
  const addonsSubtotal = Object.entries(addons).reduce((s, [code, qty]) => s + priceAddon(ADDON[code], qty, room.nights).total, 0);
  return {
    room,
    ...totals({ roomSubtotal, addonsSubtotal, discount: Math.round((roomSubtotal * discountPct) / 100), serviceFeePct: 5, vatPct: 10 }),
  };
}

describe('MB01-104 – đơn mẫu MB01-79 (sheet 6, VAT 10%)', () => {
  test.each([
    // mã, đơn, tiền phòng, dịch vụ thêm, giảm giá, phí DV, VAT, tổng
    ['B01', { slug: 'saigon-balcony-double', checkIn: '2027-01-15', checkOut: '2027-01-17' }, 5796000, 0, 0, 289800, 608580, 6694380],
    [
      'B02',
      { slug: 'dong-khoi-balcony-double', checkIn: '2026-12-23', checkOut: '2026-12-26', plan: 'breakfast', addons: { airport_pickup: 2 } },
      8658000, 900000, 0, 477900, 1003590, 11039490,
    ],
    [
      'B03',
      { slug: 'moc-lam-suite', checkIn: '2027-02-05', checkOut: '2027-02-08', plan: 'non_refundable', addons: { spa_60: 2, decoration: 1 } },
      19635000, 1800000, 0, 1071750, 2250675, 24757425,
    ],
    ['B04', { slug: 'family-two-double', checkIn: '2027-04-10', checkOut: '2027-04-12', addons: { extra_breakfast: 4 } }, 7095000, 1440000, 0, 426750, 896175, 9857925],
    ['B05', { slug: 'serene-corner-balcony-double', checkIn: '2027-01-20', checkOut: '2027-01-21' }, 3120000, 0, 0, 156000, 327600, 3603600],
    ['B06', { slug: 'saigon-balcony-twin', checkIn: '2027-01-20', checkOut: '2027-01-22' }, 5280000, 0, 0, 264000, 554400, 6098400],
    ['B07', { slug: 'verdant-calm-balcony-double', checkIn: '2027-03-10', checkOut: '2027-03-12' }, 5520000, 0, 0, 276000, 579600, 6375600],
    ['B08', { slug: 'serene-corner-balcony-twin', checkIn: '2027-01-29', checkOut: '2027-01-31', plan: 'breakfast' }, 8172000, 0, 0, 408600, 858060, 9438660],
    ['B09', { slug: 'saigon-signature-balcony', checkIn: '2026-12-08', checkOut: '2026-12-10' }, 7440000, 0, 0, 372000, 781200, 8593200],
    ['B10', { slug: 'dong-khoi-balcony-twin', checkIn: '2026-12-01', checkOut: '2026-12-03' }, 4560000, 0, 0, 228000, 478800, 5266800],
    ['B11', { slug: 'saigon-balcony-double', checkIn: '2026-12-05', checkOut: '2026-12-06' }, 2898000, 0, 0, 144900, 304290, 3347190],
    [
      'B12',
      { slug: 'saigon-balcony-twin', checkIn: '2027-01-22', checkOut: '2027-01-24', rooms: 3, discountPct: 10 },
      18216000, 0, 1821600, 819720, 1721412, 18935532,
    ],
    ['B13', { slug: 'dong-khoi-balcony-twin', checkIn: '2027-05-04', checkOut: '2027-06-03' }, 59280000, 0, 0, 2964000, 6224400, 68468400],
  ])('%s', (code, order, roomSubtotal, addonsSubtotal, discount, serviceFee, vat, total) => {
    expect(priceOrder(order)).toMatchObject({ roomSubtotal, addonsSubtotal, discount, serviceFee, vat, total });
  });

  test('B02 vắt qua ranh Cao điểm → Lễ Tết: mỗi đêm tính mùa của đêm đó (TB12)', () => {
    const { room } = priceOrder({ slug: 'dong-khoi-balcony-double', checkIn: '2026-12-23', checkOut: '2026-12-26', plan: 'breakfast' });
    expect(room.nightly.map((n) => [n.date, n.season, n.isWeekend, n.price])).toEqual([
      ['2026-12-23', 'high', false, 2520000],
      ['2026-12-24', 'holiday', false, 2880000],
      ['2026-12-25', 'holiday', true, 3258000],
    ]);
  });

  test('đơn vắt qua 31/12/2026 → 01/01/2027 dùng một mức VAT cho cả đơn (TB14)', () => {
    const r = priceOrder({ slug: 'saigon-balcony-double', checkIn: '2026-12-30', checkOut: '2027-01-02' });
    expect(r.vatPct).toBe(10);
    expect(r.vat).toBe(Math.round((r.subtotal + r.serviceFee) * 0.1));
  });
});

describe('MB01-104 – quy tắc riêng', () => {
  test('VAT là tham số: đổi VAT_PCT = 8 thì tính lại theo 8%', () => {
    const r = totals({ roomSubtotal: 5796000, serviceFeePct: 5, vatPct: 8 });
    expect(r).toMatchObject({ serviceFee: 289800, vat: 486864, total: 6572664, vatPct: 8 });
  });

  test('giảm giá chỉ trên tiền phòng, không vượt tiền phòng', () => {
    const r = totals({ roomSubtotal: 1000000, addonsSubtotal: 500000, discount: 3000000, serviceFeePct: 5, vatPct: 10 });
    expect(r.discount).toBe(1000000);
    expect(r.total).toBe(500000 + 25000 + 52500);
  });

  test('giá ghi đè theo ngày (seasonal_rates) thay cho giá cơ bản × mùa, vẫn cộng phụ thu cuối tuần', () => {
    const rt = { base_price: 2000000, weekend_surcharge_pct: 15 };
    const cal = { seasons: new Map([['2027-01-15', { code: 'high', adjustPct: 20 }]]), overrides: new Map([['2027-01-15', 3000000]]) };
    const q = quoteStay(rt, '2027-01-15', '2027-01-16', cal); // thứ Sáu
    expect(q.nightly[0]).toMatchObject({ price: 3450000, overridden: true, season: 'high' });
  });

  test('đêm chưa có lịch mùa tính theo giá cơ bản', () => {
    const q = quoteStay({ base_price: 2000000, weekend_surcharge_pct: 15 }, '2028-01-03', '2028-01-04', { seasons: new Map() });
    expect(q.total).toBe(2000000);
  });

  test('gói giá: phần trăm làm tròn từng đêm, số tiền cộng mỗi đêm', () => {
    expect(applyRatePlan(8050000, PLAN.non_refundable)).toBe(6842500);
    expect(applyRatePlan(2520000, PLAN.breakfast)).toBe(2880000);
    expect(applyRatePlan(1234567, null)).toBe(1234567);
  });

  test('add-on: giới hạn theo đơn hoặc theo phòng; theo tình trạng tính 0 đ', () => {
    expect(addonLimit(ADDON.airport_pickup, 3)).toBe(2);
    expect(addonLimit(ADDON.extra_breakfast, 2)).toBe(8);
    expect(addonLimit({ max_quantity: null }, 1)).toBeNull();
    expect(priceAddon(ADDON.late_checkout, 1, 2)).toEqual({ unitPrice: 0, quantity: 1, total: 0 });
  });
});
