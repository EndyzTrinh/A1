'use client';

// MB01-41, 44: giỏ đặt phòng phía trình duyệt. Chỉ lưu mã giỏ và token (sessionStorage), dữ liệu luôn lấy từ API.
import { api } from './clientApi';

const KEY = 'moclam.cart';

export function loadCartRef() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export const saveCartRef = (ref) => sessionStorage.setItem(KEY, JSON.stringify(ref));
export const clearCartRef = () => sessionStorage.removeItem(KEY);

export function setAdding(adding) {
  const ref = loadCartRef();
  if (ref) saveCartRef({ ...ref, adding });
}

export const cartHeaders = (ref) => (ref?.cartToken ? { 'X-Cart-Token': ref.cartToken } : {});

/** Gọi /api/carts/:id... kèm X-Cart-Token. */
export const cartApi = (ref, path = '', options = {}) =>
  api(`/api/carts/${ref.cartId}${path}`, { ...options, headers: cartHeaders(ref) });

/**
 * Đặt một phòng: nếu khách vừa bấm "Thêm phòng" (cờ adding) và cùng ngày thì thêm vào giỏ,
 * còn lại hủy giỏ cũ để nhả phòng rồi tạo giỏ mới.
 */
export async function bookRoom({ checkIn, checkOut, room }) {
  const ref = loadCartRef();
  if (ref) {
    if (ref.adding && ref.checkIn === checkIn && ref.checkOut === checkOut) {
      const res = await cartApi(ref, '/rooms', { method: 'POST', body: room });
      if (res.ok) setAdding(false);
      if (res.ok || !['HOLD_EXPIRED', 'CART_CLOSED', 'NOT_FOUND'].includes(res.error?.code)) return res;
    } else {
      await cartApi(ref, '', { method: 'DELETE' });
    }
    clearCartRef();
  }
  const res = await api('/api/carts', { method: 'POST', body: { checkIn, checkOut, rooms: [room] } });
  if (res.ok) saveCartRef({ cartId: res.data.cartId, cartToken: res.data.cartToken, checkIn, checkOut });
  return res;
}

// MB01-46: đơn vừa đặt. Giữ mã đơn và token để màn xác nhận đọc lại được khi tải lại trang.
const BOOKING_KEY = 'moclam.booking';
export const saveBookingRef = (ref) => sessionStorage.setItem(BOOKING_KEY, JSON.stringify(ref));
export function loadBookingRef() {
  try {
    return JSON.parse(sessionStorage.getItem(BOOKING_KEY));
  } catch {
    return null;
  }
}

