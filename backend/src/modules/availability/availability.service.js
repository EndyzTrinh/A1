const config = require('../../config');
const roomsRepo = require('../rooms/rooms.repository');
const repo = require('./availability.repository');
const { fitsGuests } = require('../rooms/rooms.service');
const { badRequest, notFound } = require('../../utils/httpError');
const { isValidDate, addDays, diffDays, todayIn } = require('../../utils/dates');

const MAX_CALENDAR_DAYS = 62;

/**
 * GET /api/availability – kiểm tra một hoặc nhiều hạng còn đủ `rooms` phòng cho mọi đêm
 * của kỳ lưu trú (MB01-103). Dùng cho nút "Đặt ngay" (P04), giỏ (MB01-100) và chatbot.
 */
async function checkAvailability({ stay, guests, slugs, rooms }) {
  let types = await roomsRepo.findRoomTypes();
  if (slugs.length) {
    const unknown = slugs.filter((s) => !types.some((t) => t.slug === s));
    if (unknown.length) throw notFound(`Không tìm thấy hạng phòng: ${unknown.join(', ')}`);
    types = types.filter((t) => slugs.includes(t.slug));
  }
  const counts = await repo.countAvailableRooms(stay.checkIn, stay.checkOut, types.map((t) => t.id));
  const data = types.map((t) => {
    const availableRooms = counts.get(t.id) || 0;
    return {
      roomTypeId: t.id,
      slug: t.slug,
      name: t.name_vi,
      totalRooms: t.total_rooms,
      availableRooms,
      roomsRequested: rooms,
      available: availableRooms >= rooms,
      // số khách được chia đều cho số phòng yêu cầu (BR07 áp từng phòng)
      fitsGuests: fitsGuests(t, guests && {
        adults: Math.ceil(guests.adults / rooms),
        children: Math.ceil(guests.children / rooms),
      }),
    };
  });
  return { data, meta: { stay, guests, rooms } };
}

/** Khoảng ngày cho lịch phòng trống: mặc định 31 ngày từ hôm nay, tối đa 62 ngày. */
function parseRange(query, now = new Date()) {
  const today = todayIn(config.timezone, now);
  const from = query.from || today;
  if (!isValidDate(from)) throw badRequest('from không hợp lệ (YYYY-MM-DD)', { field: 'from' });
  const to = query.to || addDays(from, 31);
  if (!isValidDate(to)) throw badRequest('to không hợp lệ (YYYY-MM-DD)', { field: 'to' });
  if (from < today) throw badRequest('from không được ở quá khứ', { field: 'from' });
  if (to <= from) throw badRequest('to phải sau from', { field: 'to' });
  if (diffDays(from, to) > MAX_CALENDAR_DAYS) {
    throw badRequest(`Mỗi lần xem tối đa ${MAX_CALENDAR_DAYS} ngày`, { field: 'to' });
  }
  return { from, to };
}

/** GET /api/room-types/:slug/calendar – số phòng trống từng đêm (lịch chọn ngày P04). */
async function calendar(slug, query) {
  const { from, to } = parseRange(query);
  const [rt] = await roomsRepo.findRoomTypes({ slug });
  if (!rt) throw notFound('Không tìm thấy hạng phòng');
  const nights = (await repo.nightlyAvailability(from, to, [rt.id])).get(rt.id);
  return {
    data: {
      slug: rt.slug,
      totalRooms: rt.total_rooms,
      nights: nights.map((n) => ({ ...n, soldOut: n.available === 0 })),
    },
    meta: { from, to },
  };
}

module.exports = { checkAvailability, calendar, parseRange };
