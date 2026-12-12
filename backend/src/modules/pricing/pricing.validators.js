const config = require('../../config');
const { badRequest, HttpError } = require('../../utils/httpError');
const { parseStay } = require('../rooms/rooms.validators');

// Kiểm tra dữ liệu đầu vào dùng chung cho tính giá (MB01-104) và giỏ đặt phòng (MB01-100).

const unprocessable = (code, message, details) => new HttpError(422, code, message, details);

function intField(value, field, { min, max, fallback }) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw badRequest(`${field} phải là số nguyên trong khoảng ${min} – ${max}`, { field });
  }
  return value;
}

function textField(value, field, { required = true, fallback } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required && fallback === undefined) throw badRequest(`Thiếu ${field}`, { field });
    return fallback;
  }
  if (typeof value !== 'string' || value.length > 80) throw badRequest(`${field} không hợp lệ`, { field });
  return value.trim();
}

/** Kỳ lưu trú trong body JSON (checkIn, checkOut) theo cùng quy tắc BR06 như tìm phòng. */
function parseStayBody(body, now = new Date()) {
  const { stay } = parseStay({ checkin: body.checkIn, checkout: body.checkOut }, now);
  if (!stay) throw badRequest('Cần chọn ngày nhận và ngày trả phòng', { field: 'checkIn' });
  return stay;
}

/** Một phòng trong giỏ / yêu cầu báo giá. */
function parseRoom(input, index = 0) {
  if (!input || typeof input !== 'object') throw badRequest('Thông tin phòng không hợp lệ', { field: `rooms[${index}]` });
  return {
    roomTypeSlug: textField(input.roomTypeSlug, `rooms[${index}].roomTypeSlug`),
    ratePlan: textField(input.ratePlan, `rooms[${index}].ratePlan`, { fallback: 'flexible' }),
    adults: intField(input.adults, `rooms[${index}].adults`, { min: 1, max: 20, fallback: 2 }),
    children: intField(input.children, `rooms[${index}].children`, { min: 0, max: 20, fallback: 0 }),
  };
}

/** Danh sách phòng: 1 – MAX_ROOMS_PER_BOOKING phòng mỗi đơn (BR08). */
function parseRooms(rooms, maxRooms = config.booking.maxRoomsPerBooking) {
  if (!Array.isArray(rooms) || rooms.length === 0) throw badRequest('Cần chọn ít nhất 1 phòng', { field: 'rooms' });
  if (rooms.length > maxRooms) {
    throw unprocessable('MAX_ROOMS', `Mỗi đơn tối đa ${maxRooms} phòng`, { maxRoomsPerBooking: maxRooms });
  }
  return rooms.map(parseRoom);
}

/** Dịch vụ thêm: [{ code, quantity }]; quantity 0 = bỏ dịch vụ đó. */
function parseAddons(items) {
  if (items === undefined || items === null) return [];
  if (!Array.isArray(items) || items.length > 20) throw badRequest('addons phải là danh sách', { field: 'addons' });
  const seen = new Set();
  return items
    .map((item, i) => {
      if (!item || typeof item !== 'object') throw badRequest('Dịch vụ thêm không hợp lệ', { field: `addons[${i}]` });
      const code = textField(item.code, `addons[${i}].code`);
      if (seen.has(code)) throw badRequest(`Dịch vụ ${code} bị lặp`, { field: `addons[${i}].code` });
      seen.add(code);
      return { code, quantity: intField(item.quantity, `addons[${i}].quantity`, { min: 0, max: 99, fallback: 1 }) };
    })
    .filter((a) => a.quantity > 0);
}

module.exports = { parseStayBody, parseRoom, parseRooms, parseAddons, unprocessable };
