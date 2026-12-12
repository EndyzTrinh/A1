const config = require('../../config');
const repo = require('./rooms.repository');
const { quoteStay } = require('../../utils/pricing');
const { loadCalendar } = require('../pricing/pricing.repository');
const { addDays, todayIn } = require('../../utils/dates');
const { badRequest, notFound } = require('../../utils/httpError');
const { VIEWS, BEDS, BATHTUBS, SORTS } = require('./rooms.validators');

function fitsGuests(rt, guests) {
  if (!guests) return true;
  // BR07: người lớn không vượt sức chứa người lớn, tổng khách không vượt tổng sức chứa
  return guests.adults <= rt.max_adults && guests.adults + guests.children <= rt.max_adults + rt.max_children;
}

// MB01-104: giá trong kết quả tìm phòng tính theo lịch mùa (BR11, BR30), cùng công thức với giỏ đặt phòng.
function toDto(rt, stay, available, calendar) {
  const pricing = stay ? quoteStay(rt, stay.checkIn, stay.checkOut, calendar && calendar.forRoomType(rt.id)) : null;
  return {
    id: rt.id,
    slug: rt.slug,
    name: rt.name_vi,
    nameEn: rt.name_en,
    shortDescription: rt.short_description,
    areaM2: rt.area_m2,
    bedType: rt.bed_type,
    capacity: { adults: rt.max_adults, children: rt.max_children },
    view: rt.view_type,
    hasBalcony: rt.has_balcony,
    bathtub: rt.bathtub_type,
    amenities: rt.amenities,
    images: rt.images,
    coverImage: rt.images[0] || null,
    priceFrom: rt.base_price,
    pricePerNight: pricing ? pricing.averagePerNight : rt.base_price,
    availability: stay
      ? { availableRooms: available, soldOut: available === 0, ...pricing }
      : null,
    _popularity: rt.popularity,
  };
}

const SORTERS = {
  price_asc: (a, b) => a.pricePerNight - b.pricePerNight,
  price_desc: (a, b) => b.pricePerNight - a.pricePerNight,
  area_desc: (a, b) => b.areaM2 - a.areaM2,
  area_asc: (a, b) => a.areaM2 - b.areaM2,
  popular: (a, b) => b._popularity - a._popularity,
};

function strip({ _popularity, ...rest }) {
  return rest;
}

async function assertAmenitiesExist(codes) {
  if (!codes.length) return;
  const known = new Set((await repo.findAmenities()).map((a) => a.code));
  const unknown = codes.filter((c) => !known.has(c));
  if (unknown.length) throw badRequest(`Tiện nghi không tồn tại: ${unknown.join(', ')}`, { field: 'amenities' });
}

/** Gợi ý các khoảng ngày lân cận (±1..3 ngày, cùng số đêm) còn phòng – UC06 luồng 6a. */
async function suggestAlternativeDates(stay, candidates, now) {
  const today = todayIn(config.timezone, now);
  const ids = candidates.map((c) => c.id);
  const suggestions = [];
  for (let i = 1; i <= config.booking.alternativeDateRange; i += 1) {
    for (const shift of [-i, i]) {
      const checkIn = addDays(stay.checkIn, shift);
      if (checkIn < today) continue;
      const checkOut = addDays(stay.checkOut, shift);
      const counts = await repo.countAvailableRooms(checkIn, checkOut, ids);
      const availableRoomTypes = [...counts.values()].filter((n) => n > 0).length;
      if (availableRoomTypes > 0) suggestions.push({ checkIn, checkOut, availableRoomTypes });
    }
  }
  return suggestions;
}

/**
 * GET /api/room-types – danh mục hạng phòng (MB01-85) kèm tìm phòng trống theo ngày,
 * số khách và lọc nâng cao (MB01-88).
 */
async function searchRoomTypes({ stay, guests, filters, sort, includeSoldOut, page, pageSize }, now = new Date()) {
  await assertAmenitiesExist(filters.amenities);

  const visible = await repo.findRoomTypes({ filters });
  const candidates = visible.filter((rt) => fitsGuests(rt, guests));
  const ids = candidates.map((c) => c.id);
  const [counts, calendar] = stay
    ? await Promise.all([repo.countAvailableRooms(stay.checkIn, stay.checkOut, ids), loadCalendar(stay.checkIn, stay.checkOut, ids)])
    : [new Map(), null];

  let items = candidates.map((rt) => toDto(rt, stay, counts.get(rt.id) || 0, calendar));

  // Lọc khoảng giá theo giá/đêm thực tế của kỳ lưu trú (hoặc giá "từ" khi chưa chọn ngày)
  if (filters.minPrice !== undefined) items = items.filter((i) => i.pricePerNight >= filters.minPrice);
  if (filters.maxPrice !== undefined) items = items.filter((i) => i.pricePerNight <= filters.maxPrice);

  const matched = items.length;
  const availableCount = stay ? items.filter((i) => !i.availability.soldOut).length : matched;
  if (stay && !includeSoldOut) items = items.filter((i) => !i.availability.soldOut);

  items.sort((a, b) => SORTERS[sort](a, b) || a.id - b.id);
  if (stay && includeSoldOut) {
    // Hạng hết phòng xếp cuối danh sách (Figma P03: thẻ mờ "Hết phòng ngày này")
    items.sort((a, b) => Number(a.availability.soldOut) - Number(b.availability.soldOut));
  }

  const total = items.length;
  const data = items.slice((page - 1) * pageSize, page * pageSize).map(strip);

  const meta = {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    sort,
    stay,
    guests,
    matchedRoomTypes: matched,
    availableRoomTypes: availableCount,
    suggestions: null,
  };

  // UC06 ngoại lệ 3b: số khách vượt sức chứa mọi hạng phòng -> gợi ý đặt nhiều phòng
  if (guests && visible.length && candidates.length === 0) {
    const all = await repo.findRoomTypes();
    if (all.every((rt) => !fitsGuests(rt, guests))) {
      meta.suggestions = {
        type: 'multi_room',
        message: `Số khách vượt sức chứa một phòng, vui lòng đặt nhiều phòng (tối đa ${config.booking.maxRoomsPerBooking} phòng/đơn)`,
        maxRoomsPerBooking: config.booking.maxRoomsPerBooking,
      };
    }
  } else if (stay && candidates.length && availableCount === 0) {
    meta.suggestions = {
      type: 'alternative_dates',
      message: 'Hết phòng cho ngày đã chọn',
      dates: await suggestAlternativeDates(stay, candidates, now),
    };
  }

  return { data, meta };
}

/** GET /api/room-types/:slug – chi tiết hạng phòng, kèm phòng trống nếu có ngày. */
async function getRoomType(slug, { stay, guests }) {
  const [rt] = await repo.findRoomTypes({ slug });
  if (!rt) throw notFound('Không tìm thấy hạng phòng');
  let available = 0;
  let calendar = null;
  if (stay) {
    const counts = await repo.countAvailableRooms(stay.checkIn, stay.checkOut, [rt.id]);
    available = counts.get(rt.id) || 0;
    calendar = await loadCalendar(stay.checkIn, stay.checkOut, [rt.id]);
  }
  return {
    ...strip(toDto(rt, stay, available, calendar)),
    description: rt.description,
    totalRooms: rt.total_rooms,
    fitsGuests: fitsGuests(rt, guests),
  };
}

/** GET /api/room-types/filters – dữ liệu dựng bộ lọc ở P03. */
async function getFilterOptions() {
  const [amenities, price] = await Promise.all([repo.findAmenities(), repo.priceRange()]);
  const toList = (obj) => Object.entries(obj).map(([code, label]) => ({ code, label }));
  return {
    views: toList(VIEWS),
    beds: toList(BEDS),
    bathtubs: toList(BATHTUBS),
    sorts: toList(SORTS),
    amenities,
    priceRange: price,
  };
}

module.exports = { searchRoomTypes, getRoomType, getFilterOptions, fitsGuests };
