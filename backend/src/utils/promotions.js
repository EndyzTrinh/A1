const { unprocessable } = require('./httpError');
const { todayIn } = require('./dates');

// MB01-115: kiểm tra và tính mã ưu đãi (BR14, quy tắc R1 – R13 của MB01-112). Hàm thuần, không đọc CSDL.

const TIMEZONE = 'Asia/Ho_Chi_Minh';
const money = (n) => `${new Intl.NumberFormat('vi-VN').format(n)} đ`;
const viDate = (d) => todayIn(TIMEZONE, d).split('-').reverse().join('/');

/** R2: viết hoa, bỏ khoảng trắng. */
const normalizeCode = (raw) => String(raw).replace(/\s+/g, '').toUpperCase();

const promoInvalid = () => unprocessable('PROMO_INVALID', 'Mã ưu đãi không hợp lệ');

/** Số tiền giảm trên các phòng được áp dụng. Giá từng đêm đã gồm mùa, cuối tuần và gói giá (R3). */
function discountFor(promo, rooms) {
  const base = rooms.reduce((sum, r) => sum + r.subtotal, 0);
  const value = Number(promo.discount_value);
  switch (promo.discount_type) {
    case 'percent':
      return Math.min(Math.round((base * value) / 100), promo.max_discount ?? Infinity, base);
    case 'amount':
      return Math.min(Math.round(value), base);
    case 'free_night': // R5: một đêm rẻ nhất của một phòng, kể cả đơn nhiều phòng
      return Math.min(...rooms.flatMap((r) => r.nightly_prices.map((n) => n.price)));
    default: // gift: tặng quà, không trừ tiền
      return 0;
  }
}

/**
 * Kiểm tra mã với giỏ; trả số tiền giảm, không đạt thì ném lỗi 422 theo mục 4 của MB01-112.
 * cart: { nights, addons_subtotal, details: [{ room_type_id, rate_plan_id, subtotal, nightly_prices }] }
 * customerUses: số lượt khách này đã dùng (R10).
 */
function evaluatePromotion(promo, cart, { customerUses = 0, now = new Date() } = {}) {
  if (!promo || !promo.is_active) throw promoInvalid();

  // R11: hiệu lực xét theo thời điểm đặt
  if (now < new Date(promo.starts_at)) {
    throw unprocessable('PROMO_EXPIRED', `Mã có hiệu lực từ ${viDate(new Date(promo.starts_at))}`);
  }
  if (now > new Date(promo.ends_at)) throw unprocessable('PROMO_EXPIRED', 'Mã đã hết hạn');

  const soldOut = promo.usage_limit !== null && promo.used_count >= promo.usage_limit;
  const customerDone = promo.per_user_limit !== null && customerUses >= promo.per_user_limit;
  if (soldOut || customerDone) throw unprocessable('PROMO_USED_UP', 'Mã đã hết lượt sử dụng');

  // R6, R8: chỉ giảm trên những phòng đúng hạng và không dùng gói bị loại trừ
  const rightType = cart.details.filter((d) => !promo.room_type_ids?.length || promo.room_type_ids.includes(d.room_type_id));
  if (!rightType.length) throw unprocessable('PROMO_NOT_APPLICABLE', 'Mã không áp dụng cho hạng phòng đã chọn');
  const rooms = rightType.filter((d) => !promo.excluded_rate_plan_ids?.includes(d.rate_plan_id));
  if (!rooms.length) throw unprocessable('PROMO_NOT_APPLICABLE', 'Mã không áp dụng cho gói giá đã chọn (Ưu đãi không hoàn hủy)');

  // R11: điều kiện mùa xét theo ngày lưu trú, mọi đêm đều phải thỏa
  const seasons = rooms.flatMap((d) => d.nightly_prices.map((n) => n.season));
  if (promo.stay_season_codes?.length && !seasons.every((s) => promo.stay_season_codes.includes(s))) {
    throw unprocessable('PROMO_NOT_APPLICABLE', 'Mã không áp dụng cho mùa của ngày lưu trú đã chọn');
  }
  if (seasons.some((s) => promo.excluded_season_codes?.includes(s))) {
    throw unprocessable('PROMO_NOT_APPLICABLE', 'Mã không áp dụng cho ngày Lễ Tết trong kỳ lưu trú');
  }

  // R7: báo phần còn thiếu; đơn tối thiểu tính trên tạm tính trước giảm
  const subtotal = cart.details.reduce((sum, d) => sum + d.subtotal, 0) + cart.addons_subtotal;
  const missingAmount = Math.max(0, (promo.min_order_amount ?? 0) - subtotal);
  const missingNights = Math.max(0, (promo.min_nights ?? 0) - cart.nights);
  if (missingAmount || missingNights) {
    const parts = [missingAmount && money(missingAmount), missingNights && `${missingNights} đêm`].filter(Boolean);
    throw unprocessable('PROMO_MIN_NOT_MET', `Đơn cần thêm ${parts.join(' và ')} để dùng mã này`, { missingAmount, missingNights });
  }

  return discountFor(promo, rooms);
}

module.exports = { evaluatePromotion, normalizeCode, promoInvalid };
