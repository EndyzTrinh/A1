'use client';

// Gọi backend từ trình duyệt kèm Access Token (trang quản trị).
// Access Token (sống 15 phút) và Refresh Token (7 ngày) lưu ở sessionStorage, mất khi đóng tab.
// Gặp 401, api() tự đổi Refresh Token lấy cặp mới rồi gọi lại một lần (MB01-83).
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const TOKEN_KEY = 'moclam.accessToken';
export const REFRESH_KEY = 'moclam.refreshToken';

export const getToken = () => (typeof window === 'undefined' ? null : sessionStorage.getItem(TOKEN_KEY));
export const getRefreshToken = () => (typeof window === 'undefined' ? null : sessionStorage.getItem(REFRESH_KEY));
export const setRefreshToken = (t) => (t ? sessionStorage.setItem(REFRESH_KEY, t) : sessionStorage.removeItem(REFRESH_KEY));
/** Truyền null để xóa phiên (cả Access và Refresh Token). */
export const setToken = (t) => {
  if (t) sessionStorage.setItem(TOKEN_KEY, t);
  else {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
  }
};

/** Đọc payload JWT (không xác thực chữ ký, chỉ để hiển thị vai trò và chặn tự thao tác). */
export function tokenPayload(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part));
  } catch {
    return null;
  }
}

let refreshing = null;

/** Đổi Refresh Token lấy cặp mới; nhiều request cùng 401 thì chỉ gọi một lần. */
function refreshSession() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return Promise.resolve(false);
  refreshing ??= fetch(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
    .then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data?.accessToken) {
        setToken(null);
        return false;
      }
      setToken(json.data.accessToken);
      setRefreshToken(json.data.refreshToken);
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Đăng xuất: thu hồi phiên trên server (không chờ lỗi) rồi xóa token ở trình duyệt. */
export async function signOut() {
  const refreshToken = getRefreshToken();
  setToken(null);
  if (!refreshToken) return;
  try {
    await fetch(`${API_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch { /* server không phản hồi thì thôi, token đã xóa ở máy */ }
}

export async function api(path, { method = 'GET', body, params, headers } = {}, retried = false) {
  const qs = params
    ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString()
    : '';
  const token = getToken();
  let res;
  try {
    res = await fetch(`${API_URL}${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: {
        ...headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, error: { message: 'Không kết nối được API, hãy chạy backend (npm run dev trong thư mục backend)' } };
  }
  if (res.status === 401 && !retried && token && !path.startsWith('/api/auth/') && (await refreshSession())) {
    return api(path, { method, body, params, headers }, true);
  }
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: json.data, meta: json.meta, error: json.error };
}
