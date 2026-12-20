const { badRequest } = require('../../utils/httpError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+\d{8,15}|0\d{9,10})$/; // số trong nước, hoặc số quốc tế dạng +mã nước
const PAYMENT_METHODS = ['vnpay', 'momo', 'pay_at_hotel'];

function text(value, field, label, { min = 1, max }) {
  const out = typeof value === 'string' ? value.trim() : '';
  if (out.length < min || out.length > max) throw badRequest(`${label} không hợp lệ`, { field });
  return out;
}

/** Dữ liệu tạo đơn (MB01-105): giỏ, người đặt, yêu cầu đặc biệt, phương thức thanh toán. */
function parseBookingRequest(body = {}) {
  const { cartId, guest = {}, paymentMethod, specialRequests } = body;
  if (!Number.isInteger(cartId) || cartId < 1) throw badRequest('cartId không hợp lệ', { field: 'cartId' });

  const fullName = text(guest?.fullName, 'guest.fullName', 'Họ tên', { min: 2, max: 120 });
  const email = text(guest?.email, 'guest.email', 'Email', { max: 255 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest('Email không hợp lệ', { field: 'guest.email' });
  const phone = text(guest?.phone, 'guest.phone', 'Số điện thoại', { max: 25 }).replace(/[\s.-]/g, '');
  if (!PHONE_RE.test(phone)) throw badRequest('Số điện thoại không hợp lệ', { field: 'guest.phone' });

  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw badRequest('Phương thức thanh toán không hợp lệ', { field: 'paymentMethod', allowed: PAYMENT_METHODS });
  }
  const notes = specialRequests ? text(specialRequests, 'specialRequests', 'Yêu cầu đặc biệt (tối đa 500 ký tự)', { max: 500 }) : null;

  return { cartId, guest: { fullName, email, phone }, paymentMethod, specialRequests: notes };
}

/** Mã đơn trên đường dẫn: số nguyên dương. */
function parseBookingId(raw) {
  if (!/^[1-9]\d{0,9}$/.test(raw)) throw badRequest('Mã đơn không hợp lệ', { field: 'id' });
  return Number(raw);
}

module.exports = { parseBookingRequest, parseBookingId };
