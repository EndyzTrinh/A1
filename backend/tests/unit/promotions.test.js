const { evaluatePromotion, normalizeCode } = require('../../src/utils/promotions');
const { totals } = require('../../src/utils/pricing');

// MB01-115: BR14 và quy tắc MB01-112. Số liệu lấy từ bộ dữ liệu kiểm thử MB01-79 và ví dụ trong tài liệu.
const NOW = new Date('2027-01-05T10:00:00+07:00');
const FLEX = 1;
const NON_REF = 3;
const base = {
  is_active: true, starts_at: '2026-12-01T00:00:00+07:00', ends_at: '2027-12-31T23:59:59+07:00', usage_limit: 100, used_count: 0,
  per_user_limit: 2, room_type_ids: null, excluded_rate_plan_ids: [NON_REF], stay_season_codes: null, excluded_season_codes: null,
  min_order_amount: null, min_nights: null, max_discount: null, discount_value: null,
};
const DIRECT10 = { ...base, code: 'DIRECT10', discount_type: 'percent', discount_value: 10, max_discount: 2000000 };
const STAY3 = { ...base, code: 'STAY3', discount_type: 'free_night', min_nights: 3, excluded_season_codes: ['holiday'] };
const LOWSEASON = { ...base, code: 'LOWSEASON300', discount_type: 'amount', discount_value: 300000, min_order_amount: 3000000, stay_season_codes: ['low'] };
const LOVE = { ...base, code: 'LOVE', discount_type: 'gift', min_nights: 2, room_type_ids: [1] };

const room = (prices, { type = 1, plan = FLEX, season = 'high' } = {}) => ({
  room_type_id: type,
  rate_plan_id: plan,
  subtotal: prices.reduce((a, b) => a + b, 0),
  nightly_prices: prices.map((price) => ({ price, season })),
});
const cart = (details, addons = 0) => ({ nights: details[0].nightly_prices.length, addons_subtotal: addons, details });
const run = (promo, c, opts) => evaluatePromotion(promo, c, { now: NOW, ...opts });
const errorOf = (...args) => {
  try {
    run(...args);
  } catch (err) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  return null;
};

describe('số tiền giảm', () => {
  test('đơn B12: 3 phòng × 2 đêm × 3.036.000, DIRECT10 giảm 1.821.600, tổng 18.935.532', () => {
    const discount = run(DIRECT10, cart([1, 2, 3].map(() => room([3036000, 3036000]))));
    expect(discount).toBe(1821600);
    expect(totals({ roomSubtotal: 18216000, discount, serviceFeePct: 5, vatPct: 10 }).total).toBe(18935532);
  });

  test('ví dụ STAY3: miễn đêm rẻ nhất 2.100.000, tổng 5.214.825', () => {
    const discount = run(STAY3, cart([room([2100000, 2100000, 2415000], { season: 'low' })]));
    expect(discount).toBe(2100000);
    expect(totals({ roomSubtotal: 6615000, discount, serviceFeePct: 5, vatPct: 10 }).total).toBe(5214825);
  });

  test('ví dụ SRS Bảng 7.3: không giảm trên dịch vụ thêm, tổng 4.885.650', () => {
    const discount = run(DIRECT10, cart([room([2100000, 2100000])], 450000));
    expect(discount).toBe(420000);
    expect(totals({ roomSubtotal: 4200000, addonsSubtotal: 450000, discount, serviceFeePct: 5, vatPct: 10 }).total).toBe(4885650);
  });

  test('giảm % có trần; giảm số tiền không vượt tiền phòng; quà tặng không trừ tiền', () => {
    expect(run(DIRECT10, cart([room([15000000, 15000000])]))).toBe(2000000);
    expect(run({ ...LOWSEASON, min_order_amount: null }, cart([room([200000], { season: 'low' })]))).toBe(200000);
    expect(run(LOVE, cart([room([2000000, 2000000])]))).toBe(0);
  });

  test('đơn nhiều phòng: STAY3 chỉ miễn 1 đêm của 1 phòng', () => {
    expect(run(STAY3, cart([room([3000000, 3000000, 3000000]), room([2500000, 2600000, 2700000])]))).toBe(2500000);
  });

  test('đơn nhiều hạng, nhiều gói: chỉ giảm trên phòng được áp dụng (R6, R8)', () => {
    const promo = { ...DIRECT10, room_type_ids: [1] };
    expect(run(promo, cart([room([2000000]), room([5000000], { type: 2 }), room([3000000], { plan: NON_REF })]))).toBe(200000);
  });
});

describe('điều kiện áp dụng', () => {
  const ok = cart([room([2000000, 2000000])]);

  test('không có mã, đang tạm dừng: PROMO_INVALID', () => {
    expect(errorOf(null, ok)).toMatchObject({ status: 422, code: 'PROMO_INVALID' });
    expect(errorOf({ ...DIRECT10, is_active: false }, ok)).toMatchObject({ code: 'PROMO_INVALID' });
  });

  test('hiệu lực xét theo thời điểm đặt, tính cả hai đầu', () => {
    const edge = { ...DIRECT10, starts_at: NOW, ends_at: NOW };
    expect(run(edge, ok)).toBe(400000);
    expect(errorOf({ ...DIRECT10, ends_at: '2026-11-30T23:59:59+07:00' }, ok)).toMatchObject({ code: 'PROMO_EXPIRED', message: 'Mã đã hết hạn' });
    expect(errorOf({ ...DIRECT10, starts_at: '2027-04-01T00:00:00+07:00' }, ok)).toMatchObject({
      code: 'PROMO_EXPIRED', message: 'Mã có hiệu lực từ 01/04/2027',
    });
  });

  test('hết lượt chung hoặc hết lượt của khách: PROMO_USED_UP', () => {
    expect(errorOf({ ...DIRECT10, used_count: 100 }, ok)).toMatchObject({ code: 'PROMO_USED_UP' });
    expect(errorOf(DIRECT10, ok, { customerUses: 2 })).toMatchObject({ code: 'PROMO_USED_UP' });
    expect(run({ ...DIRECT10, used_count: 99 }, ok, { customerUses: 1 })).toBe(400000);
    expect(run({ ...DIRECT10, usage_limit: null, per_user_limit: null, used_count: 9999 }, ok, { customerUses: 50 })).toBe(400000);
  });

  test('TB15: gói Không hoàn hủy; hạng phòng ngoài danh sách: PROMO_NOT_APPLICABLE', () => {
    expect(errorOf(DIRECT10, cart([room([2000000], { plan: NON_REF })]))).toMatchObject({ code: 'PROMO_NOT_APPLICABLE' });
    expect(errorOf(LOVE, cart([room([2000000, 2000000], { type: 2 })]))).toMatchObject({ code: 'PROMO_NOT_APPLICABLE' });
  });

  test('điều kiện mùa xét theo đêm lưu trú (R11)', () => {
    expect(errorOf(LOWSEASON, cart([room([4000000], { season: 'high' })]))).toMatchObject({ code: 'PROMO_NOT_APPLICABLE' });
    const crossing = room([2000000, 2000000, 2000000]);
    crossing.nightly_prices[2].season = 'holiday';
    expect(errorOf(STAY3, cart([crossing]))).toMatchObject({ code: 'PROMO_NOT_APPLICABLE' });
  });

  test('chưa đạt tối thiểu: báo phần còn thiếu (R7)', () => {
    expect(errorOf(LOWSEASON, cart([room([2500000], { season: 'low' })]))).toMatchObject({
      code: 'PROMO_MIN_NOT_MET', message: 'Đơn cần thêm 500.000 đ để dùng mã này', details: { missingAmount: 500000, missingNights: 0 },
    });
    expect(errorOf(STAY3, ok)).toMatchObject({ code: 'PROMO_MIN_NOT_MET', message: 'Đơn cần thêm 1 đêm để dùng mã này' });
    expect(run(LOWSEASON, cart([room([2500000], { season: 'low' })], 500000))).toBe(300000); // tính cả dịch vụ thêm
  });
});

test('chuẩn hóa mã: viết hoa, bỏ khoảng trắng (R2)', () => {
  expect(normalizeCode(' direct 10 ')).toBe('DIRECT10');
});
