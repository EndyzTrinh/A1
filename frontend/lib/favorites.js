'use client';

import { api, getToken, tokenPayload } from './clientApi';

// MB01-43: danh sách yêu thích của khách (API /api/me/favorites). Gọi một lần, dùng chung cho mọi nút tim trên trang.
let cache = null;
const listeners = new Set();

/** Chỉ tài khoản Khách có quyền favorites.manage (BR05). */
export function canUseFavorites() {
  const token = getToken();
  const payload = token && tokenPayload(token);
  return Boolean(payload && payload.role === 'guest' && (!payload.exp || payload.exp * 1000 > Date.now()));
}

export function loadFavorites(force = false) {
  if (!canUseFavorites()) return Promise.resolve(new Set());
  if (!cache || force) {
    cache = api('/api/me/favorites').then((res) => new Set(res.ok ? res.data.map((f) => f.roomTypeId) : []));
  }
  return cache;
}

export function onFavoritesChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function toggleFavorite(roomTypeId, saved) {
  const res = await api(`/api/me/favorites/${roomTypeId}`, { method: saved ? 'DELETE' : 'PUT' });
  if (res.status !== 204) return { ok: false, error: res.error?.message || 'Không lưu được, vui lòng thử lại' };
  const set = await loadFavorites();
  if (saved) set.delete(roomTypeId); else set.add(roomTypeId);
  listeners.forEach((fn) => fn(set));
  return { ok: true };
}
