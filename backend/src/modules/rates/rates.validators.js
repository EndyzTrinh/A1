const { HttpError, badRequest } = require('../../utils/httpError');
const { isValidDate } = require('../../utils/dates');

// Kiểm tra dữ liệu gửi lên cho màn hình A07 (MB01-42). Chỉ nhận các trường được liệt kê, bỏ qua trường lạ.

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function str(body, key, { min = 1, max = 100, required = false } = {}) {
  if (!has(body, key) || body[key] === undefined) {
    if (required) throw badRequest(`Thiếu ${key}`, { field: key });
    return undefined;
  }
  const v = typeof body[key] === 'string' ? body[key].trim() : '';
  if (v.length < min || v.length > max) throw badRequest(`${key} phải dài ${min}–${max} ký tự`, { field: key });
  return v;
}

function optStr(body, key, max) {
  if (!has(body, key)) return undefined;
  if (body[key] === null || body[key] === '') return null;
  return str(body, key, { min: 1, max });
}

function num(body, key, { min, max, int = false, required = false, nullable = false } = {}) {
  if (!has(body, key) || body[key] === undefined) {
    if (required) throw badRequest(`Thiếu ${key}`, { field: key });
    return undefined;
  }
  if (nullable && body[key] === null) return null;
  const v = Number(body[key]);
  if (typeof body[key] === 'boolean' || body[key] === '' || !Number.isFinite(v) || (int && !Number.isInteger(v)) || v < min || v > max) {
    throw badRequest(`${key} phải là số${int ? ' nguyên' : ''} từ ${min} đến ${max}`, { field: key });
  }
  return v;
}

function bool(body, key) {
  if (!has(body, key) || body[key] === undefined) return undefined;
  if (typeof body[key] !== 'boolean') throw badRequest(`${key} phải là true/false`, { field: key });
  return body[key];
}

function oneOf(body, key, values, { required = false } = {}) {
  if (!has(body, key) || body[key] === undefined) {
    if (required) throw badRequest(`Thiếu ${key}`, { field: key });
    return undefined;
  }
  if (!values.includes(body[key])) throw badRequest(`${key} chỉ nhận ${values.join(', ')}`, { field: key });
  return body[key];
}

function code(body, { required }) {
  const v = str(body, 'code', { min: 3, max: 30, required });
  if (v !== undefined && !/^[a-z][a-z0-9_]{2,29}$/.test(v)) {
    throw badRequest('code chỉ gồm chữ thường, số, dấu gạch dưới (3–30 ký tự)', { field: 'code' });
  }
  return v;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Mã không hợp lệ', { field: 'id' });
  return id;
}

function parseYear(value) {
  if (value === undefined || value === '') return undefined;
  const y = Number(value);
  if (!Number.isInteger(y) || y < 2026 || y > 2030) throw badRequest('year phải từ 2026 đến 2030', { field: 'year' });
  return y;
}

function season(body) {
  const out = {
    name: str(body, 'name', { max: 60 }),
    adjustPct: num(body, 'adjustPct', { min: -50, max: 200 }),
    color: undefined,
  };
  if (has(body, 'color')) {
    if (typeof body.color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(body.color)) throw badRequest('color dạng #RRGGBB', { field: 'color' });
    out.color = body.color.toUpperCase();
  }
  return out;
}

/** Lịch mùa: danh sách khoảng ngày, không chồng lấn (BR30). */
function periods(body) {
  const list = body?.periods;
  if (!Array.isArray(list) || list.length === 0 || list.length > 200) {
    throw badRequest('periods phải là danh sách 1–200 khoảng ngày', { field: 'periods' });
  }
  const out = list.map((p, i) => {
    const field = `periods[${i}]`;
    if (!p || typeof p !== 'object') throw badRequest('Khoảng ngày không hợp lệ', { field });
    if (!isValidDate(p.startDate) || !isValidDate(p.endDate)) throw badRequest('Ngày phải dạng YYYY-MM-DD', { field });
    if (p.endDate < p.startDate) throw badRequest('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu', { field });
    if (typeof p.seasonCode !== 'string') throw badRequest('Thiếu seasonCode', { field });
    const note = p.note == null || p.note === '' ? null : String(p.note).trim().slice(0, 100);
    return { seasonCode: p.seasonCode, startDate: p.startDate, endDate: p.endDate, note };
  });
  const sorted = [...out].sort((a, b) => a.startDate.localeCompare(b.startDate));
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].startDate <= sorted[i - 1].endDate) {
      throw new HttpError(409, 'SEASON_OVERLAP',
        `Khoảng ${sorted[i - 1].startDate} – ${sorted[i - 1].endDate} chồng lên ${sorted[i].startDate} – ${sorted[i].endDate}`, { field: 'periods' });
    }
  }
  return sorted;
}

function ratePlan(body, { create }) {
  const out = {
    code: create ? code(body, { required: true }) : undefined,
    name: str(body, 'name', { max: 100, required: create }),
    nameEn: str(body, 'nameEn', { max: 100 }),
    description: optStr(body, 'description', 500),
    adjustType: oneOf(body, 'adjustType', ['percent', 'amount'], { required: create }),
    adjustValue: undefined,
    refundable: bool(body, 'refundable'),
    freeCancelHours: num(body, 'freeCancelHours', { min: 0, max: 720, int: true, nullable: true }),
    includesBreakfast: bool(body, 'includesBreakfast'),
    allowPayAtHotel: bool(body, 'allowPayAtHotel'),
    isActive: bool(body, 'isActive'),
    roomTypeIds: undefined,
  };
  if (has(body, 'adjustValue')) out.adjustValue = num(body, 'adjustValue', { min: -10000000, max: 10000000 });
  else if (create) out.adjustValue = 0;
  if (has(body, 'roomTypeIds')) {
    if (!Array.isArray(body.roomTypeIds) || !body.roomTypeIds.every((x) => Number.isInteger(x) && x > 0)) {
      throw badRequest('roomTypeIds phải là danh sách mã hạng phòng', { field: 'roomTypeIds' });
    }
    out.roomTypeIds = [...new Set(body.roomTypeIds)];
  }
  return out;
}

/** Ràng buộc giữa các trường của gói giá (BR12, BR18), kiểm tra trên bản ghi sau khi gộp. */
function checkRatePlan(p) {
  if (p.adjust_type === 'percent' && (p.adjust_value < -90 || p.adjust_value > 100)) {
    throw badRequest('Điều chỉnh theo % phải từ -90 đến 100', { field: 'adjustValue' });
  }
  if (p.adjust_type === 'amount' && !Number.isInteger(Number(p.adjust_value))) {
    throw badRequest('Điều chỉnh theo số tiền phải là số nguyên (đồng)', { field: 'adjustValue' });
  }
  if (!p.refundable && p.free_cancel_hours != null) {
    throw badRequest('Gói không hoàn hủy không có thời hạn hủy miễn phí', { field: 'freeCancelHours' });
  }
  if (p.refundable && p.free_cancel_hours == null) {
    throw badRequest('Gói hoàn hủy cần số giờ hủy miễn phí', { field: 'freeCancelHours' });
  }
}

function addon(body, { create }) {
  return {
    code: create ? code(body, { required: true }) : undefined,
    name: str(body, 'name', { max: 100, required: create }),
    nameEn: str(body, 'nameEn', { max: 100 }),
    description: optStr(body, 'description', 300),
    price: num(body, 'price', { min: 0, max: 100000000, int: true, required: create }),
    unit: oneOf(body, 'unit', ['per_booking', 'per_person_night', 'per_unit'], { required: create }),
    maxQuantity: num(body, 'maxQuantity', { min: 1, max: 50, int: true, nullable: true }),
    limitScope: oneOf(body, 'limitScope', ['per_booking', 'per_room']),
    priceOnRequest: bool(body, 'priceOnRequest'),
    requiresConfirmation: bool(body, 'requiresConfirmation'),
    isActive: bool(body, 'isActive'),
  };
}

module.exports = { parseId, parseYear, season, periods, ratePlan, checkRatePlan, addon };
