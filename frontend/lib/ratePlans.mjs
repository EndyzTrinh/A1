// MB01-92: dữ liệu gói giá và lịch phòng trống cho trang chi tiết phòng.
import { addDays, diffDays } from './stayDates.mjs';

const MAX_CALENDAR_DAYS = 62; // khớp GET /api/room-types/:slug/calendar

/** Thẻ chính sách ngắn của một gói giá. */
export function planTags(plan) {
  const tags = [];
  if (!plan.refundable) tags.push('Không hoàn hủy');
  else if (plan.freeCancelHours) tags.push(`Hủy miễn phí trước ${plan.freeCancelHours} giờ`);
  if (plan.includesBreakfast) tags.push('Kèm ăn sáng');
  if (plan.allowPayAtHotel) tags.push('Trả tại khách sạn');
  return tags;
}

/** Các đoạn [from, to) liền nhau, mỗi đoạn tối đa 62 ngày, phủ `days` ngày kể từ `today`. */
export function calendarRanges(today, days) {
  const end = addDays(today, days);
  const ranges = [];
  for (let from = today; from < end; ) {
    const to = diffDays(from, end) > MAX_CALENDAR_DAYS ? addDays(from, MAX_CALENDAR_DAYS) : end;
    ranges.push({ from, to });
    from = to;
  }
  return ranges;
}

/** Các ngày hết phòng từ danh sách đoạn lịch đã tải (`data` của API calendar). */
export const soldOutDates = (parts) => parts.flatMap((p) => p.nights.filter((n) => n.soldOut).map((n) => n.date));
