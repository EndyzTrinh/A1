// MB01-48 – Lịch sử đặt phòng và hủy đặt phòng (UC14, UC15). Hàm thuần, kiểm thử bằng node:test.

export const BOOKING_TABS = [
  { key: 'upcoming', label: 'Sắp tới', empty: 'Bạn chưa có đơn đặt phòng sắp tới.' },
  { key: 'completed', label: 'Đã hoàn thành', empty: 'Chưa có đơn nào đã hoàn thành.' },
  { key: 'cancelled', label: 'Đã hủy', empty: 'Bạn chưa hủy đơn nào.' },
];

const STATUS = {
  pending_payment: { label: 'Chờ thanh toán', tone: 'warn' },
  confirmed: { label: 'Đã xác nhận', tone: 'ok' },
  checked_in: { label: 'Đang lưu trú', tone: 'ok' },
  completed: { label: 'Đã hoàn thành', tone: 'neutral' },
  cancelled: { label: 'Đã hủy', tone: 'bad' },
  expired: { label: 'Hết hạn giữ phòng', tone: 'bad' },
  no_show: { label: 'Không đến nhận phòng', tone: 'bad' },
};

export function statusBadge({ status }) {
  return STATUS[status] || { label: status, tone: 'neutral' };
}

// Khớp CANCEL_REASONS của backend (bookings.validators.js)
export const CANCEL_REASONS = [
  { value: 'change_plan', label: 'Thay đổi kế hoạch' },
  { value: 'found_other', label: 'Tìm được nơi lưu trú khác' },
  { value: 'booking_mistake', label: 'Đặt nhầm ngày hoặc phòng' },
  { value: 'health', label: 'Lý do sức khỏe' },
  { value: 'other', label: 'Lý do khác' },
];

export function formatDeadline(iso) {
  if (!iso) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hourCycle: 'h23',
    }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${parts.hour}:${parts.minute}, ${parts.day}/${parts.month}/${parts.year}`;
}

/** Lời giải thích chính sách hủy từ báo giá cancel-quote (BR18). `free` = hủy không mất phí. */
export function cancelPolicy(quote) {
  const until = formatDeadline(quote.freeCancelUntil);
  switch (quote.policy) {
    case 'free':
      return { free: true, text: until ? `Hủy miễn phí đến ${until}.` : 'Hủy miễn phí.' };
    case 'late_fee':
      return { free: false, text: `Đã quá hạn hủy miễn phí${until ? ` (${until})` : ''}. Phí hủy bằng giá đêm đầu tiên của phòng, dịch vụ thêm đã trả không được hoàn.` };
    case 'non_refundable':
      return { free: false, text: 'Phòng thuộc gói không hoàn hủy nên khách sạn giữ toàn bộ số tiền đã trả.' };
    case 'partly_non_refundable':
      return { free: false, text: 'Một số phòng thuộc gói không hoàn hủy nên khách sạn giữ tiền các phòng đó, phòng còn lại hủy miễn phí.' };
    default:
      return { free: quote.cancelFee === 0, text: '' };
  }
}

export function cancelPayload({ reason, note, refundAmount }) {
  const trimmed = (note || '').trim();
  return { reason, ...(trimmed ? { note: trimmed } : {}), expectedRefund: refundAmount };
}

/** Chuyển phản hồi lỗi của POST /cancel thành thông báo; 409 kèm báo giá mới để hộp thoại hiện lại số tiền. */
export function cancelFailure(res) {
  if (res.status === 409 && res.error?.code === 'CANCEL_QUOTE_CHANGED') {
    return { requote: res.error.details, message: 'Số tiền hoàn đã thay đổi, vui lòng xem lại rồi xác nhận hủy' };
  }
  return { message: res.error?.message || 'Không hủy được đơn, vui lòng thử lại' };
}
