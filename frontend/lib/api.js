const API_URL = process.env.API_URL || 'http://localhost:4000';

/** Gọi backend từ Server Component; trả { ok, status, body }. */
export async function apiGet(path, params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  ).toString();
  try {
    const res = await fetch(`${API_URL}${path}${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
    return { ok: res.ok, status: res.status, body: await res.json() };
  } catch {
    return { ok: false, status: 0, body: { error: { message: 'Không kết nối được API, hãy chạy backend (npm run dev trong thư mục backend)' } } };
  }
}

/** POST JSON từ Server Component; trả { ok, status, body }. */
export async function apiPost(path, payload) {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    return { ok: res.ok, status: res.status, body: await res.json() };
  } catch {
    return { ok: false, status: 0, body: { error: { message: 'Không kết nối được API' } } };
  }
}

export const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;
