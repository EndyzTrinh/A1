const { totals } = require('./pricing');
const { todayIn } = require('./dates');

// MB01-116: điều kiện hủy trực tuyến và số tiền hoàn (UC15, BR18). Hàm thuần, không đọc CSDL.

const TIMEZONE = 'Asia/Ho_Chi_Minh';
const HOUR_MS = 60 * 60 * 1000;
const DEFAULT_FREE_HOURS = 48;

/** Giờ nhận phòng theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
const checkInAt = (checkIn, time) => new Date(`${checkIn}T${time}:00+07:00`);

/** Lý do không hủy trực tuyến được, hoặc null nếu hủy được. */
function cancelBlockedReason(booking, now = new Date()) {
  if (booking.status === 'cancelled') return 'Đơn đã được hủy trước đó';
  if (booking.status === 'checked_in') return 'Đơn đã nhận phòng, vui lòng liên hệ lễ tân';
  const holdLapsed = booking.status === 'pending_payment' && booking.hold_expires_at && new Date(booking.hold_expires_at) <= now;
  if (!['pending_payment', 'confirmed'].includes(booking.status) || holdLapsed) return 'Đơn không còn hiệu lực để hủy';
  if (todayIn(TIMEZONE, now) > booking.check_in) return 'Đã qua ngày nhận phòng, vui lòng liên hệ lễ tân';
  return null;
}

/**
 * Phí hủy và tiền hoàn tại thời điểm `now` (BR18):
 *  - chưa thanh toán online xong (pending_payment): không phí;
 *  - gói Không hoàn hủy: giữ toàn bộ tiền phòng đó;
 *  - gói hoàn hủy, còn ≥ 48 giờ trước giờ nhận phòng: không phí, hoàn cả dịch vụ thêm;
 *  - gói hoàn hủy, dưới 48 giờ: phí = đêm đầu của phòng; dịch vụ thêm đã trả không được hoàn.
 * Phí gồm phí dịch vụ và VAT theo tỷ lệ chụp lúc đặt; đơn có mã ưu đãi thì phí giảm theo cùng tỷ lệ.
 * Đơn chưa trả tiền (trả tại khách sạn) không có tiền hoàn, phí được ghi lại để lễ tân thu.
 */
function cancellationQuote(booking, { checkInTime = '14:00', now = new Date() } = {}) {
  const paid = booking.payment_status === 'paid';
  const hoursLeft = (checkInAt(booking.check_in, checkInTime) - now) / HOUR_MS;
  const isFree = (d) => d.refundable && hoursLeft >= (d.free_cancel_hours ?? DEFAULT_FREE_HOURS);
  const allNonRefundable = booking.details.every((d) => !d.refundable);
  const allFree = booking.details.every(isFree);

  let policy = 'free';
  let fee = 0;
  if (booking.status !== 'pending_payment' && !allFree) {
    const roomFee = booking.details.reduce((sum, d) => {
      if (isFree(d)) return sum;
      return sum + (d.refundable ? d.nightly_prices[0].price : d.subtotal);
    }, 0);
    const late = booking.details.some((d) => d.refundable && !isFree(d));
    if (allNonRefundable) policy = 'non_refundable';
    else policy = late ? 'late_fee' : 'partly_non_refundable'; // đơn nhiều phòng, một số phòng dùng gói Không hoàn hủy
    const keepAddons = paid && (allNonRefundable || late);
    fee = totals({
      roomSubtotal: roomFee,
      addonsSubtotal: keepAddons ? booking.addons_subtotal : 0,
      discount: booking.room_subtotal ? (booking.discount_amount * roomFee) / booking.room_subtotal : 0,
      serviceFeePct: booking.service_fee_pct,
      vatPct: booking.vat_pct,
    }).total;
  }

  const paidAmount = paid ? booking.total_amount : 0;
  const freeHours = Math.max(0, ...booking.details.filter((d) => d.refundable).map((d) => d.free_cancel_hours ?? DEFAULT_FREE_HOURS));
  return {
    policy,
    freeCancelUntil: allNonRefundable ? null : new Date(checkInAt(booking.check_in, checkInTime) - freeHours * HOUR_MS).toISOString(),
    paidAmount,
    cancelFee: paid ? Math.min(fee, paidAmount) : fee,
    refundAmount: Math.max(0, paidAmount - fee),
  };
}

module.exports = { cancelBlockedReason, cancellationQuote };
