// MB01-40: quy tắc ngày lưu trú. Ngày là chuỗi YYYY-MM-DD, tính bằng UTC nên không lệch theo múi giờ trình duyệt.
export const HOTEL_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const MAX_NIGHTS = 30; // BR06, khớp config.booking của backend
export const MAX_ADVANCE_DAYS = 365;

const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const toIso = (date) => date.toISOString().slice(0, 10);

export function addDays(iso, days) {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export const diffDays = (from, to) => Math.round((toDate(to) - toDate(from)) / 86400000);

export const todayInHotel = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function formatStayDate(iso) {
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${WEEKDAYS[toDate(iso).getUTCDay()]}, ${day}/${month}/${year}`;
}

const NO_DATES = new Set();

/** Có đêm nào hết phòng trong các đêm từ ngày nhận đến trước ngày trả không. `soldOut` là Set các ngày hết phòng. */
export function hasSoldOutNight(checkin, checkout, soldOut = NO_DATES) {
  for (let date = checkin; date < checkout; date = addDays(date, 1)) if (soldOut.has(date)) return true;
  return false;
}

/**
 * `active` là ô đang chọn: 'checkin' hoặc 'checkout'. `soldOut`: các đêm hết phòng của hạng phòng đang xem
 * (ngày nhận không được trùng đêm hết phòng; ngày trả không được vượt qua đêm hết phòng).
 */
export function isSelectable(date, range, active, today, soldOut = NO_DATES) {
  if (date < today) return false;
  const lastCheckin = addDays(today, MAX_ADVANCE_DAYS);
  if (active === 'checkout' && range.checkin && date > range.checkin) {
    return diffDays(range.checkin, date) <= MAX_NIGHTS && !hasSoldOutNight(range.checkin, date, soldOut);
  }
  return date <= lastCheckin && !soldOut.has(date);
}

/** Kết quả sau khi bấm một ngày: khoảng ngày mới và ô cần chọn tiếp (null là đã xong). */
export function pickDate(range, date, active, soldOut = NO_DATES) {
  if (active === 'checkout' && range.checkin && date > range.checkin) {
    return { range: { checkin: range.checkin, checkout: date }, next: null };
  }
  const keep =
    active === 'checkin' &&
    range.checkout > date &&
    diffDays(date, range.checkout) <= MAX_NIGHTS &&
    !hasSoldOutNight(date, range.checkout, soldOut);
  return { range: { checkin: date, checkout: keep ? range.checkout : '' }, next: 'checkout' };
}

/** Các tuần của tháng `YYYY-MM`, bắt đầu từ thứ Hai; ô ngoài tháng là null. */
export function monthGrid(month) {
  const first = `${month}-01`;
  const lead = (toDate(first).getUTCDay() + 6) % 7;
  const cells = Array(lead).fill(null);
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) cells.push(date);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export const addMonths = (month, count) => {
  const date = toDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return toIso(date).slice(0, 7);
};

/** Thông báo lỗi trước khi gửi form; chuỗi rỗng là hợp lệ. Không chọn ngày nào vẫn được, trừ khi `required`. */
export function stayError({ checkin, checkout }, today, { required = false, soldOut = NO_DATES } = {}) {
  if (!checkin && !checkout && !required) return '';
  if (!checkin || !checkout) return 'Vui lòng chọn cả ngày nhận và ngày trả phòng';
  if (checkin < today) return 'Ngày nhận phòng không được ở quá khứ';
  if (checkin > addDays(today, MAX_ADVANCE_DAYS)) return `Chỉ nhận đặt trước tối đa ${MAX_ADVANCE_DAYS} ngày`;
  if (checkout <= checkin) return 'Ngày trả phòng phải sau ngày nhận phòng';
  if (diffDays(checkin, checkout) > MAX_NIGHTS) return `Mỗi đơn tối đa ${MAX_NIGHTS} đêm`;
  if (hasSoldOutNight(checkin, checkout, soldOut)) return 'Có đêm đã hết phòng trong khoảng ngày này, vui lòng chọn ngày khác';
  return '';
}
