const config = require('../../config');
const db = require('../../db');
const carts = require('../carts/carts.service');
const promotions = require('../promotions/promotions.service');
const pricingRepo = require('../pricing/pricing.repository');
const { unprocessable } = require('../pricing/pricing.validators');
const { todayIn } = require('../../utils/dates');
const { HttpError } = require('../../utils/httpError');

/** Mã đơn ML-ddmm-nnnn (BR17): ngày tạo theo giờ Việt Nam, số thứ tự lấy từ id nên không trùng. */
function bookingCode(id, now = new Date()) {
  const today = todayIn(config.timezone, now);
  return `ML-${today.slice(8, 10)}${today.slice(5, 7)}-${String(id).padStart(4, '0')}`;
}

/**
 * MB01-105: chuyển giỏ thành đơn. Thanh toán online: đơn pending_payment, giữ nguyên hạn giữ phòng của giỏ (BR09).
 * Trả tại khách sạn (BR15): không có bước thanh toán online để chờ nên đơn confirmed ngay, bỏ hạn giữ và khóa tạm
 * (phòng vẫn bị chiếm vì đơn confirmed chặn phòng).
 */
async function createBooking({ cartId, guest, paymentMethod, specialRequests }, access) {
  const { promoError, booking } = await db.withTransaction(async (client) => {
    // forUpdate: hai lần bấm "Đặt phòng" cùng lúc phải xếp hàng, chỉ lần đầu tạo được đơn
    const cart = await carts.loadCart(cartId, access, client, { forUpdate: true });
    if (['pending_payment', 'confirmed'].includes(cart.status)) {
      throw new HttpError(409, 'CART_CLOSED', 'Giỏ này đã được đặt', { code: cart.code });
    }
    carts.assertOpen(cart);

    const payAtHotel = paymentMethod === 'pay_at_hotel';
    if (payAtHotel && !cart.details.every((d) => d.allow_pay_at_hotel)) {
      throw unprocessable('PAY_AT_HOTEL_NOT_ALLOWED', 'Gói giá đã chọn không hỗ trợ trả tại khách sạn');
    }

    const customer = { userId: cart.user_id ?? access.user?.id ?? null, email: guest.email };
    if (cart.promotion) {
      const problem = await carts.recheckPromotion(client, cart, customer);
      if (problem) return { promoError: problem }; // giỏ đã gỡ mã, còn giữ phòng; khách xem tổng mới rồi đặt lại
      await promotions.setCustomer(client, cartId, customer);
    }

    await client.query(
      `UPDATE bookings
          SET code = $2, status = $3::varchar, guest_name = $4, guest_email = $5, guest_phone = $6, special_requests = $7,
              payment_method = $8, user_id = COALESCE(user_id, $9),
              hold_expires_at = CASE WHEN $3::varchar = 'confirmed' THEN NULL ELSE hold_expires_at END, updated_at = now()
        WHERE id = $1`,
      [
        cartId,
        bookingCode(cartId),
        payAtHotel ? 'confirmed' : 'pending_payment',
        guest.fullName,
        guest.email,
        guest.phone,
        specialRequests,
        paymentMethod,
        access.user?.id ?? null,
      ],
    );
    if (payAtHotel) {
      await client.query("DELETE FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [cartId]);
      await promotions.consume(client, cartId);
    }

    return { booking: await toBookingDto(await carts.loadCart(cartId, access, client), client) };
  });
  if (promoError) throw promoError;
  return booking;
}

async function toBookingDto(saved, client = db) {
  const settings = await pricingRepo.loadSettings(client);
  const { cartId: id, secondsLeft, maxRooms, allowPayAtHotel, ...summary } = carts.toDto(saved, settings);
  return {
    bookingId: id,
    code: saved.code,
    ...summary,
    paymentMethod: saved.payment_method,
    paymentStatus: saved.payment_status,
    guest: { fullName: saved.guest_name, email: saved.guest_email, phone: saved.guest_phone },
    specialRequests: saved.special_requests,
  };
}

/** MB01-46: đọc lại đơn đã đặt cho màn xác nhận. Quyền như giỏ; giỏ đang giữ chỗ (holding) chưa phải đơn. */
async function getBooking(id, access) {
  const saved = await carts.loadCart(id, access);
  if (saved.status === 'holding') throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy đơn đặt phòng');
  return toBookingDto(saved);
}

module.exports = { createBooking, getBooking };
