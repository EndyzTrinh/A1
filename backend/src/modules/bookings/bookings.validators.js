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

const CANCEL_REASONS = ['change_plan', 'found_other', 'booking_mistake', 'health', 'other'];

/** Hủy đơn (MB01-116): lý do chọn sẵn, ghi chú tùy ý, số tiền hoàn khách vừa xem ở bước xác nhận. */
function parseCancelRequest(body = {}) {
  const { reason, note, expectedRefund } = body;
  if (!CANCEL_REASONS.includes(reason)) throw badRequest('Cần chọn lý do hủy', { field: 'reason', allowed: CANCEL_REASONS });
  if (expectedRefund !== undefined && (!Number.isInteger(expectedRefund) || expectedRefund < 0)) {
    throw badRequest('expectedRefund không hợp lệ', { field: 'expectedRefund' });
  }
  return { reason, note: note ? text(note, 'note', 'Ghi chú (tối đa 255 ký tự)', { max: 255 }) : null, expectedRefund };
}

const TABS = ['upcoming', 'completed', 'cancelled'];

/** Lịch sử đặt phòng: tab và phân trang. */
function parseHistoryQuery(query = {}) {
  const tab = query.tab ?? 'upcoming';
  if (!TABS.includes(tab)) throw badRequest('tab không hợp lệ', { field: 'tab', allowed: TABS });
  const number = (field, fallback, max) => {
    const raw = query[field] ?? String(fallback);
    if (!/^[1-9]\d{0,5}$/.test(raw) || Number(raw) > max) throw badRequest(`${field} không hợp lệ`, { field });
    return Number(raw);
  };
  return { tab, page: number('page', 1, 100000), pageSize: number('pageSize', 10, 50) };
}

module.exports = { parseBookingRequest, parseBookingId, parseCancelRequest, parseHistoryQuery };
