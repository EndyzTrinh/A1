const config = require('../../config');
const db = require('../../db');
const carts = require('../carts/carts.service');
const promotions = require('../promotions/promotions.service');
const { lockRoomTypes } = require('../availability/availability.repository');
const pricingRepo = require('../pricing/pricing.repository');
const { unprocessable } = require('../pricing/pricing.validators');
const { cancelBlockedReason, cancellationQuote } = require('../../utils/cancellation');
const { todayIn } = require('../../utils/dates');
const { HttpError, notFound } = require('../../utils/httpError');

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
    // Khóa hạng phòng rồi mới xét hạn giữ: đúng lúc giỏ hết hạn, khách khác có thể đang lấy chính phòng này
    await lockRoomTypes(client, cart.details.map((d) => d.room_type_id));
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
    canCancel: cancelBlockedReason(saved) === null,
    cancellation: saved.status === 'cancelled'
      ? {
        cancelledAt: saved.cancelled_at,
        reason: saved.cancel_reason,
        note: saved.cancel_note,
        cancelFee: saved.cancel_fee,
        refundAmount: saved.refund_amount,
      }
      : null,
  };
}

/** MB01-46: đọc lại đơn đã đặt cho màn xác nhận. Quyền như giỏ; giỏ đang giữ chỗ (holding) chưa phải đơn. */
async function getBooking(id, access) {
  return toBookingDto(await loadBooking(id, access));
}

/** Đơn đã đặt; giỏ chưa bấm Đặt phòng (kể cả giỏ đã hủy hoặc hết hạn, mã CART-) không phải đơn. */
async function loadBooking(id, access, client = db, options = {}) {
  const saved = await carts.loadCart(id, access, client, options);
  if (saved.code.startsWith('CART-')) throw notFound('Không tìm thấy đơn đặt phòng');
  return saved;
}

const HISTORY_TABS = {
  upcoming: ['pending_payment', 'confirmed', 'checked_in'],
  completed: ['completed'],
  cancelled: ['cancelled', 'expired', 'no_show'],
};

/** MB01-116: đơn của thành viên theo tab (UC14, FR09.01). Sắp tới xếp theo ngày nhận gần nhất, tab khác theo mới nhất. */
async function listOwnBookings(userId, { tab, page, pageSize }) {
  const where = "b.user_id = $1 AND b.status = ANY($2) AND b.code NOT LIKE 'CART-%'";
  const params = [userId, HISTORY_TABS[tab]];
  const total = (await db.query(`SELECT COUNT(*)::int AS n FROM bookings b WHERE ${where}`, params)).rows[0].n;
  const { rows } = await db.query(
    `SELECT b.*, (SELECT json_agg(json_build_object('slug', t.slug, 'name', t.name_vi) ORDER BY d.id)
                    FROM booking_details d JOIN room_types t ON t.id = d.room_type_id WHERE d.booking_id = b.id) AS rooms
       FROM bookings b
      WHERE ${where}
      ORDER BY ${tab === 'upcoming' ? 'b.check_in, b.id' : 'b.check_in DESC, b.id DESC'}
      LIMIT $3 OFFSET $4`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return {
    data: rows.map((b) => ({
      bookingId: b.id,
      code: b.code,
      status: b.status,
      paymentStatus: b.payment_status,
      checkIn: b.check_in,
      checkOut: b.check_out,
      nights: b.nights,
      rooms: b.rooms ?? [],
      total: b.total_amount,
      cancelFee: b.cancel_fee,
      refundAmount: b.refund_amount,
      canCancel: cancelBlockedReason(b) === null,
    })),
    meta: { tab, page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

async function quoteFor(booking, client) {
  const blocked = cancelBlockedReason(booking);
  if (blocked) throw unprocessable('CANCEL_NOT_ALLOWED', blocked, { status: booking.status });
  const { rows } = await client.query("SELECT value FROM settings WHERE key = 'CHECKIN_TIME'");
  return cancellationQuote(booking, { checkInTime: rows[0]?.value });
}

/** MB01-116: phí hủy và tiền hoàn dự kiến, để khách xem trước khi xác nhận (FR09.03). */
async function getCancelQuote(id, access) {
  const booking = await loadBooking(id, access);
  return { bookingId: booking.id, code: booking.code, ...(await quoteFor(booking, db)) };
}

/**
 * MB01-116: khách hủy đơn (UC15). Phòng trống lại ngay vì đơn cancelled không chặn phòng; lượt mã ưu đãi được hoàn;
 * đơn đã trả tiền tạo yêu cầu hoàn (transactions, kind = refund, status = pending) để xử lý sau.
 * payment_status giữ nguyên 'paid' đến khi hoàn tiền xong. Email xác nhận hủy làm ở MB01-117.
 */
async function cancelBooking(id, { reason, note, expectedRefund }, access) {
  return db.withTransaction(async (client) => {
    const booking = await loadBooking(id, access, client, { forUpdate: true });
    const quote = await quoteFor(booking, client);
    // Khách mở hộp thoại lúc còn miễn phí rồi bấm hủy sau mốc 48 giờ: báo lại số mới thay vì âm thầm thu phí
    if (expectedRefund !== undefined && expectedRefund !== quote.refundAmount) {
      throw new HttpError(409, 'CANCEL_QUOTE_CHANGED', 'Số tiền hoàn đã thay đổi, vui lòng xem lại trước khi hủy', quote);
    }

    await client.query(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3, cancel_note = $4,
                           cancel_fee = $5, refund_amount = $6, hold_expires_at = NULL, updated_at = now()
        WHERE id = $1`,
      [id, access.user?.id ?? null, reason, note, quote.cancelFee, quote.refundAmount],
    );
    await client.query("DELETE FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [id]);
    await client.query("UPDATE payments SET status = 'cancelled', updated_at = now() WHERE booking_id = $1 AND status = 'pending'", [id]);
    await promotions.release(client, id);
    if (quote.refundAmount > 0) {
      const { rowCount } = await client.query(
        `INSERT INTO transactions (payment_id, kind, status, amount, reason)
         SELECT id, 'refund', 'pending', $2, $3 FROM payments WHERE booking_id = $1 AND status = 'paid'`,
        [id, quote.refundAmount, reason],
      );
      if (!rowCount) throw new Error(`Đơn ${booking.code} đã trả tiền nhưng không có payments để hoàn`);
    }
    return toBookingDto(await loadBooking(id, access, client), client);
  });
}

module.exports = { createBooking, getBooking, listOwnBookings, getCancelQuote, cancelBooking };
