const { eachNight, weekday } = require('./dates');

// MB01-104: Tính giá đặt phòng (BR11 – BR13, Đặc tả Backend mục 6.3). Các hàm ở đây là hàm thuần
// (không đọc CSDL) để unit test bằng bộ dữ liệu kiểm thử MB01-79; dữ liệu mùa, gói giá, add-on
// và tham số do modules/pricing nạp từ CSDL rồi truyền vào.
//
//   Giá đêm cơ sở = seasonal_rates.price nếu có ghi đè cho đêm đó,
//                   nếu không thì base_price × (1 + % mùa của đêm đó / 100)          (BR11, BR30)
//   Phụ thu cuối tuần: đêm thứ Sáu, thứ Bảy × (1 + weekend_surcharge_pct / 100)       (BR11)
//   Gói giá: percent → round(giá × (1 + v/100)); amount → giá + v (mỗi đêm, mỗi phòng)   (BR12)
//   Tạm tính = Σ tiền phòng + Σ dịch vụ thêm; giảm giá chỉ trên tiền phòng, không vượt tiền phòng
//   Phí dịch vụ = round(SERVICE_FEE_PCT × (tạm tính − giảm giá))
//   VAT = round(VAT_PCT × (tạm tính − giảm giá + phí dịch vụ)); VAT_PCT là tham số (mặc định 10)  (BR13)
//   Tổng = tạm tính − giảm giá + phí dịch vụ + VAT. Mọi số tiền là VNĐ nguyên, làm tròn đến đồng.

const WEEKEND_NIGHTS = new Set([5, 6]); // đêm thứ Sáu, thứ Bảy (BR11)

const round = (n) => Math.round(n);

/**
 * Giá từng đêm của một hạng phòng trong kỳ lưu trú (chưa áp gói giá).
 * `calendar` (tùy chọn): { seasons: Map<date, { code, adjustPct }>, overrides: Map<date, price> }.
 * Không truyền calendar thì tính theo giá cơ bản + phụ thu cuối tuần (như Sprint 3).
 */
function quoteStay(roomType, checkIn, checkOut, calendar = {}) {
  const surcharge = Number(roomType.weekend_surcharge_pct || 0);
  const seasons = calendar.seasons || new Map();
  const overrides = calendar.overrides || new Map();
  const nightly = eachNight(checkIn, checkOut).map((date) => {
    const isWeekend = WEEKEND_NIGHTS.has(weekday(date));
    const season = seasons.get(date) || null;
    const override = overrides.get(date);
    const basePrice = override ?? round(roomType.base_price * (1 + (season ? season.adjustPct : 0) / 100));
    const price = round(basePrice * (isWeekend ? 1 + surcharge / 100 : 1));
    return { date, price, isWeekend, season: season ? season.code : null, overridden: override !== undefined };
  });
  const total = nightly.reduce((sum, n) => sum + n.price, 0);
  return {
    nights: nightly.length,
    nightly,
    total,
    averagePerNight: nightly.length ? round(total / nightly.length) : 0,
  };
}

/** Áp gói giá lên giá một đêm (BR12). */
function applyRatePlan(price, plan) {
  if (!plan) return price;
  const value = Number(plan.adjust_value ?? plan.adjustValue ?? 0);
  const type = plan.adjust_type ?? plan.adjustType;
  return type === 'percent' ? round(price * (1 + value / 100)) : price + round(value);
}

/** Tiền phòng của một phòng: giá từng đêm sau phụ thu và gói giá. */
function priceRoom(roomType, checkIn, checkOut, plan, calendar) {
  const stay = quoteStay(roomType, checkIn, checkOut, calendar);
  const nightly = stay.nightly.map((n) => ({ ...n, roomPrice: n.price, price: applyRatePlan(n.price, plan) }));
  const subtotal = nightly.reduce((sum, n) => sum + n.price, 0);
  return { nights: stay.nights, nightly, subtotal, pricePerNight: stay.nights ? round(subtotal / stay.nights) : 0 };
}

/** Số lượng tối đa của add-on cho đơn có `rooms` phòng (FR06.04); null = không giới hạn. */
function addonLimit(addon, rooms) {
  const max = addon.max_quantity ?? addon.maxQuantity;
  if (max === null || max === undefined) return null;
  const scope = addon.limit_scope ?? addon.limitScope;
  return scope === 'per_room' ? max * rooms : max;
}

/**
 * Tiền một dịch vụ thêm. per_unit, per_booking: đơn giá × số lượng;
 * per_person_night: đơn giá × số suất × số đêm (ăn sáng thêm 4 người × 2 đêm, đơn B04).
 * Add-on "theo tình trạng" (nhận sớm, trả muộn) tính 0 đ lúc đặt, chờ khách sạn xác nhận.
 */
function priceAddon(addon, quantity, nights) {
  const onRequest = Boolean(addon.price_on_request ?? addon.priceOnRequest);
  const unitPrice = onRequest ? 0 : addon.price;
  const multiplier = addon.unit === 'per_person_night' ? nights : 1;
  return { unitPrice, quantity, total: unitPrice * quantity * multiplier };
}

/** Phí dịch vụ, VAT và tổng tiền (BR13). Tỷ lệ tính theo %, ví dụ vatPct = 10. */
function totals({ roomSubtotal, addonsSubtotal = 0, discount = 0, serviceFeePct, vatPct }) {
  const subtotal = roomSubtotal + addonsSubtotal;
  const appliedDiscount = Math.min(Math.max(round(discount), 0), roomSubtotal);
  const taxable = subtotal - appliedDiscount;
  const serviceFee = round((taxable * Number(serviceFeePct)) / 100);
  const vat = round(((taxable + serviceFee) * Number(vatPct)) / 100);
  return {
    roomSubtotal,
    addonsSubtotal,
    subtotal,
    discount: appliedDiscount,
    serviceFeePct: Number(serviceFeePct),
    serviceFee,
    vatPct: Number(vatPct),
    vat,
    total: taxable + serviceFee + vat,
    currency: 'VND',
  };
}

module.exports = { quoteStay, applyRatePlan, priceRoom, addonLimit, priceAddon, totals, WEEKEND_NIGHTS };
