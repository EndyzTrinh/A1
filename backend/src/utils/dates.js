// Xử lý ngày dạng chuỗi YYYY-MM-DD theo lịch (không giờ) để tránh lệch múi giờ.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function toUtc(value) {
  return new Date(`${value}T00:00:00Z`);
}

function addDays(value, days) {
  return new Date(toUtc(value).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

function diffDays(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Ngày hôm nay theo giờ khách sạn (mặc định Asia/Ho_Chi_Minh). */
function todayIn(timezone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
}

/** Danh sách các đêm lưu trú: từ ngày nhận đến trước ngày trả. */
function eachNight(checkIn, checkOut) {
  const nights = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) nights.push(d);
  return nights;
}

/** 0 = Chủ nhật ... 5 = thứ Sáu, 6 = thứ Bảy */
function weekday(value) {
  return toUtc(value).getUTCDay();
}

module.exports = { isValidDate, addDays, diffDays, todayIn, eachNight, weekday };
