'use client';

// Gọi backend từ trình duyệt kèm Access Token (trang quản trị).
// Token lưu ở sessionStorage; khi có API đăng nhập (MB01-83) trang đăng nhập sẽ ghi vào cùng khóa này.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const TOKEN_KEY = 'moclam.accessToken';

export const getToken = () => (typeof window === 'undefined' ? null : sessionStorage.getItem(TOKEN_KEY));
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

/** Đọc payload JWT (không xác thực chữ ký, chỉ để hiển thị vai trò và chặn tự thao tác). */
export function tokenPayload(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part));
  } catch {
    return null;
  }
}

export async function api(path, { method = 'GET', body, params } = {}) {
  const qs = params
    ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString()
    : '';
  const token = getToken();
  let res;
  try {
    res = await fetch(`${API_URL}${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, error: { message: 'Không kết nối được API, hãy chạy backend (npm run dev trong thư mục backend)' } };
  }
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: json.data, meta: json.meta, error: json.error };
}
