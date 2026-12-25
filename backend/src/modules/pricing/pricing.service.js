const db = require('../../db');
const repo = require('./pricing.repository');
const { priceRoom, priceAddon, addonLimit, totals } = require('../../utils/pricing');
const { fitsGuests } = require('../rooms/rooms.service');
const { notFound } = require('../../utils/httpError');
const { unprocessable } = require('./pricing.validators');

// MB01-104: Tính tổng chi phí đặt phòng = tiền phòng (mùa, cuối tuần, gói giá) + dịch vụ thêm
// + phí dịch vụ + VAT (tham số settings.VAT_PCT). Dùng cho POST /api/pricing/quote, giỏ đặt phòng
// (MB01-100) và công cụ quote_price của chatbot.

function ratePlanDto(p) {
  return {
    code: p.code,
    name: p.name_vi,
    nameEn: p.name_en,
    description: p.description,
    adjustType: p.adjust_type,
    adjustValue: Number(p.adjust_value),
    refundable: p.refundable,
    freeCancelHours: p.free_cancel_hours,
    includesBreakfast: p.includes_breakfast,
    allowPayAtHotel: p.allow_pay_at_hotel,
  };
}

function addonDto(a) {
  return {
    code: a.code,
    name: a.name_vi,
    nameEn: a.name_en,
    description: a.description,
    imageUrl: a.image_url,
    price: a.price,
    unit: a.unit,
    maxQuantity: a.max_quantity,
    limitScope: a.limit_scope,
    priceOnRequest: a.price_on_request,
    requiresConfirmation: a.requires_confirmation,
  };
}

/**
 * Định giá từng phòng: kiểm tra hạng phòng, sức chứa (BR07), gói giá áp cho hạng (BR12),
 * rồi tính giá từng đêm theo lịch mùa. Trả các dòng phòng kèm room_type và rate_plan gốc.
 */
async function priceRooms(stay, rooms, client = db) {
  const slugs = [...new Set(rooms.map((r) => r.roomTypeSlug))];
  const types = await repo.findRoomTypesBySlug(slugs, client);
  const typeBySlug = new Map(types.map((t) => [t.slug, t]));
  const missing = slugs.filter((s) => !typeBySlug.has(s));
  if (missing.length) throw notFound(`Không tìm thấy hạng phòng: ${missing.join(', ')}`);

  const plans = await repo.findRatePlans({ codes: [...new Set(rooms.map((r) => r.ratePlan))] }, client);
  const planByCode = new Map(plans.map((p) => [p.code, p]));
  const calendar = await repo.loadCalendar(stay.checkIn, stay.checkOut, types.map((t) => t.id), client);

  return rooms.map((room, i) => {
    const rt = typeBySlug.get(room.roomTypeSlug);
    if (!fitsGuests(rt, room)) {
      throw unprocessable('CAPACITY_EXCEEDED', `${rt.name_vi} tối đa ${rt.max_adults} người lớn, ${rt.max_children} trẻ em`, {
        field: `rooms[${i}]`,
        capacity: { adults: rt.max_adults, children: rt.max_children },
      });
    }
    const plan = planByCode.get(room.ratePlan);
    if (!plan || !plan.room_type_ids.includes(rt.id)) {
      throw unprocessable('RATE_PLAN_NOT_AVAILABLE', `Gói giá ${room.ratePlan} không áp dụng cho ${rt.name_vi}`, {
        field: `rooms[${i}].ratePlan`,
      });
    }
    const priced = priceRoom(rt, stay.checkIn, stay.checkOut, plan, calendar.forRoomType(rt.id));
    return { ...room, roomType: rt, plan, ...priced };
  });
}

/** Định giá dịch vụ thêm và kiểm tra số lượng tối đa (FR06.04, TB33). */
async function priceAddons(items, { nights, roomCount }, client = db) {
  if (!items.length) return [];
  const addons = await repo.findAddons(items.map((a) => a.code), client);
  const byCode = new Map(addons.map((a) => [a.code, a]));
  return items.map((item, i) => {
    const addon = byCode.get(item.code);
    if (!addon) throw unprocessable('ADDON_NOT_FOUND', `Không có dịch vụ ${item.code}`, { field: `addons[${i}].code` });
    const limit = addonLimit(addon, roomCount);
    if (limit !== null && item.quantity > limit) {
      throw unprocessable('ADDON_LIMIT', `${addon.name_vi} tối đa ${limit} cho đơn này`, {
        field: `addons[${i}].quantity`,
        maxQuantity: limit,
      });
    }
    return { addon, ...priceAddon(addon, item.quantity, nights) };
  });
}

function roomLineDto(line) {
  return {
    roomType: { id: line.roomType.id, slug: line.roomType.slug, name: line.roomType.name_vi },
    ratePlan: ratePlanDto(line.plan),
    adults: line.adults,
    children: line.children,
    nights: line.nights,
    nightly: line.nightly.map((n) => ({ date: n.date, season: n.season, isWeekend: n.isWeekend, price: n.price })),
    subtotal: line.subtotal,
    pricePerNight: line.pricePerNight,
  };
}

function addonLineDto(line) {
  return {
    code: line.addon.code,
    name: line.addon.name_vi,
    unit: line.addon.unit,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    total: line.total,
    priceOnRequest: line.addon.price_on_request,
    requiresConfirmation: line.addon.requires_confirmation,
  };
}

/** Tổng tiền từ các dòng đã định giá; tỷ lệ phí dịch vụ và VAT đọc từ settings. */
function summarize(roomLines, addonLines, settings, discount = 0) {
  return totals({
    roomSubtotal: roomLines.reduce((s, l) => s + l.subtotal, 0),
    addonsSubtotal: addonLines.reduce((s, l) => s + l.total, 0),
    discount,
    serviceFeePct: settings.SERVICE_FEE_PCT,
    vatPct: settings.VAT_PCT,
  });
}

/** POST /api/pricing/quote – báo giá không giữ phòng. */
async function quote({ stay, rooms, addons }) {
  const settings = await repo.loadSettings();
  if (rooms.length > settings.MAX_ROOMS_PER_BOOKING) {
    throw unprocessable('MAX_ROOMS', `Mỗi đơn tối đa ${settings.MAX_ROOMS_PER_BOOKING} phòng`);
  }
  const roomLines = await priceRooms(stay, rooms);
  const addonLines = await priceAddons(addons, { nights: stay.nights, roomCount: rooms.length });
  return {
    stay,
    rooms: roomLines.map(roomLineDto),
    addons: addonLines.map(addonLineDto),
    pricing: summarize(roomLines, addonLines, settings),
  };
}

/** GET /api/rate-plans – gói giá đang bán; lọc theo hạng phòng nếu có. */
async function listRatePlans(roomTypeSlug) {
  let roomTypeId;
  if (roomTypeSlug) {
    const [rt] = await repo.findRoomTypesBySlug([roomTypeSlug]);
    if (!rt) throw notFound('Không tìm thấy hạng phòng');
    roomTypeId = rt.id;
  }
  return (await repo.findRatePlans({ roomTypeId })).map(ratePlanDto);
}

async function listAddons() {
  return (await repo.findAddons()).map(addonDto);
}

module.exports = { quote, priceRooms, priceAddons, summarize, roomLineDto, addonLineDto, ratePlanDto, listRatePlans, listAddons };
