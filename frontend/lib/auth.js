'use client';

import { api, setRefreshToken, setToken } from './clientApi';

// Gọi API xác thực của MB01-83. Tên đường dẫn theo dự kiến trong auth.routes.js;
// khi backend chốt khác, chỉ cần sửa ở đây.
export const AUTH_ENDPOINTS = {
  login: '/api/auth/login',
  register: '/api/auth/register',
  forgot: '/api/auth/forgot-password',
  reset: '/api/auth/reset-password',
  me: '/api/auth/me',
};

const NOT_READY = 'Chức năng này cần API đăng nhập (MB01-83), backend chưa hoàn thành.';

/** Trả { ok, data, error, fieldErrors }. 404 nghĩa là backend chưa có endpoint. */
export async function authRequest(key, body) {
  const res = await api(AUTH_ENDPOINTS[key], { method: 'POST', body });
  if (res.status === 404) return { ok: false, error: NOT_READY };
  if (!res.ok) {
    const field = res.error?.details?.field;
    return { ok: false, error: res.error?.message || 'Có lỗi xảy ra, vui lòng thử lại', fieldErrors: field ? { [field]: res.error.message } : {} };
  }
  if (res.data?.accessToken) {
    setToken(res.data.accessToken);
    setRefreshToken(res.data.refreshToken);
  }
  return { ok: true, data: res.data };
}

/** BR02: tối thiểu 8 ký tự, có cả chữ và số (khớp backend utils/password.js). */
export function passwordProblem(pw) {
  if (pw.length < 8) return 'Mật khẩu tối thiểu 8 ký tự';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Mật khẩu cần có cả chữ và số';
  return null;
}

export const emailProblem = (email) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : 'Email không hợp lệ');
