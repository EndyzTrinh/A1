const config = require('../../config');
const { badRequest } = require('../../utils/httpError');
const { parseStay } = require('../rooms/rooms.validators');

/** Dữ liệu giữ phòng (MB01-101): kỳ lưu trú và số khách theo BR06, BR07; tối đa 3 phòng mỗi đơn (BR08). */
function parseHoldRequest(body = {}) {
  const { stay, guests } = parseStay(body);
  if (!stay) throw badRequest('Cần chọn cả ngày nhận và ngày trả phòng', { field: 'checkin' });

  const max = config.booking.maxRoomsPerBooking;
  const rooms = Array.isArray(body.rooms) ? body.rooms : [];
  if (!rooms.length) throw badRequest('Cần chọn ít nhất một phòng', { field: 'rooms' });
  const valid = rooms.every((r) => r && typeof r.roomType === 'string' && Number.isInteger(r.quantity) && r.quantity >= 1);
  if (!valid) throw badRequest('Mỗi mục gồm roomType và quantity là số nguyên từ 1', { field: 'rooms' });
  if (new Set(rooms.map((r) => r.roomType)).size !== rooms.length) {
    throw badRequest('Mỗi hạng phòng chỉ khai báo một lần', { field: 'rooms' });
  }
  const total = rooms.reduce((sum, r) => sum + r.quantity, 0);
  if (total > max) throw badRequest(`Mỗi đơn tối đa ${max} phòng`, { field: 'rooms' });

  const { adults, children } = guests ?? { adults: 2, children: 0 };
  if (adults < total) throw badRequest('Mỗi phòng cần ít nhất một người lớn', { field: 'adults' });

  return { stay, adults, children, rooms: rooms.map((r) => ({ roomType: r.roomType, quantity: r.quantity })) };
}

module.exports = { parseHoldRequest };
