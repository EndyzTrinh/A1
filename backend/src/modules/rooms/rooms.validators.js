const config = require('../../config');
const { badRequest } = require('../../utils/httpError');
const { isValidDate, addDays, diffDays, todayIn } = require('../../utils/dates');

const VIEWS = {
  song: 'View sông',
  pho: 'Hướng phố',
  'noi-khu': 'Nội khu',
  'san-thuong': 'Sân thượng',
};
const BEDS = { king: 'Giường King', queen: 'Giường Queen', twin: 'Hai giường đơn' };
const BATHTUBS = { 'trong-nha': 'Bồn tắm trong phòng', 'lo-thien': 'Bồn tắm lộ thiên' };
const SORTS = {
  price_asc: 'Giá thấp → cao',
  price_desc: 'Giá cao → thấp',
  area_desc: 'Diện tích lớn → nhỏ',
  area_asc: 'Diện tích nhỏ → lớn',
  popular: 'Phổ biến',
};

function list(value) {
  if (value === undefined || value === '') return [];
  const raw = Array.isArray(value) ? value.join(',') : String(value);
  return [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))];
}

function int(value, field, { min, max, fallback }) {
  if (value === undefined || value === '') return fallback;
  if (!/^\d+$/.test(String(value))) throw badRequest(`${field} phải là số nguyên`, { field });
  const n = Number(value);
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
    throw badRequest(`${field} phải trong khoảng ${min} – ${max}`, { field });
  }
  return n;
}

function bool(value, field) {
  if (value === undefined || value === '') return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw badRequest(`${field} chỉ nhận true hoặc false`, { field });
}

function enumList(value, allowed, field) {
  const items = list(value);
  const invalid = items.filter((v) => !(v in allowed));
  if (invalid.length) {
    throw badRequest(`${field} không hợp lệ: ${invalid.join(', ')}`, {
      field,
      allowed: Object.keys(allowed),
    });
  }
  return items;
}

/**
 * Kỳ lưu trú và số khách (MB01-85, FR03.01, BR06, BR07).
 * Trả về stay = null khi chưa chọn ngày (chỉ xem danh mục).
 */
function parseStay(query, now = new Date()) {
  const { checkin, checkout } = query;
  const adults = int(query.adults, 'adults', { min: 1, max: 20, fallback: undefined });
  const children = int(query.children, 'children', { min: 0, max: 20, fallback: 0 });

  if (!checkin && !checkout) {
    return { stay: null, guests: adults === undefined ? null : { adults, children } };
  }
  if (!checkin || !checkout) {
    throw badRequest('Cần chọn cả ngày nhận và ngày trả phòng', { field: checkin ? 'checkout' : 'checkin' });
  }
  if (!isValidDate(checkin)) throw badRequest('Ngày nhận phòng không hợp lệ (YYYY-MM-DD)', { field: 'checkin' });
  if (!isValidDate(checkout)) throw badRequest('Ngày trả phòng không hợp lệ (YYYY-MM-DD)', { field: 'checkout' });

  const today = todayIn(config.timezone, now);
  const { maxNights, maxDaysAhead } = config.booking;
  if (checkin < today) throw badRequest('Ngày nhận phòng không được ở quá khứ', { field: 'checkin' });
  if (checkin > addDays(today, maxDaysAhead)) {
    throw badRequest(`Chỉ nhận đặt trước tối đa ${maxDaysAhead} ngày`, { field: 'checkin' });
  }
  if (checkout <= checkin) throw badRequest('Ngày trả phòng phải sau ngày nhận phòng', { field: 'checkout' });
  const nights = diffDays(checkin, checkout);
  if (nights > maxNights) throw badRequest(`Mỗi đơn tối đa ${maxNights} đêm`, { field: 'checkout' });

  return {
    stay: { checkIn: checkin, checkOut: checkout, nights },
    guests: { adults: adults ?? 2, children },
  };
}

/** Bộ lọc nâng cao và sắp xếp (MB01-88, FR02.04). */
function parseFilters(query) {
  const filters = {
    views: enumList(query.view, VIEWS, 'view'),
    beds: enumList(query.bed, BEDS, 'bed'),
    balcony: bool(query.balcony, 'balcony'),
    bathtub: undefined,
    amenities: list(query.amenities),
    minPrice: int(query.minPrice, 'minPrice', { min: 0, max: 1e9, fallback: undefined }),
    maxPrice: int(query.maxPrice, 'maxPrice', { min: 0, max: 1e9, fallback: undefined }),
    minArea: int(query.minArea, 'minArea', { min: 0, max: 1000, fallback: undefined }),
  };

  if (query.bathtub !== undefined && query.bathtub !== '') {
    if (query.bathtub in BATHTUBS) filters.bathtub = query.bathtub;
    else filters.bathtub = bool(query.bathtub, 'bathtub');
  }
  if (filters.minPrice !== undefined && filters.maxPrice !== undefined && filters.minPrice > filters.maxPrice) {
    throw badRequest('minPrice không được lớn hơn maxPrice', { field: 'minPrice' });
  }

  const sort = query.sort || 'price_asc';
  if (!(sort in SORTS)) throw badRequest('sort không hợp lệ', { field: 'sort', allowed: Object.keys(SORTS) });

  return {
    filters,
    sort,
    includeSoldOut: bool(query.includeSoldOut, 'includeSoldOut') ?? false,
    page: int(query.page, 'page', { min: 1, max: 1000, fallback: 1 }),
    pageSize: int(query.pageSize, 'pageSize', { min: 1, max: 50, fallback: 8 }),
  };
}

module.exports = { parseStay, parseFilters, VIEWS, BEDS, BATHTUBS, SORTS };
