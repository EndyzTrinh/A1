'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/clientApi';

export default function AcceptInvite() {
  const token = useSearchParams().get('token') || '';
  const [form, setForm] = useState({ password: '', confirm: '', phone: '' });
  const [state, setState] = useState({ error: null, done: null, busy: false });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (form.password !== form.confirm) return setState({ ...state, error: 'Mật khẩu nhập lại không khớp' });
    setState({ ...state, busy: true, error: null });
    const res = await api('/api/auth/accept-invite', {
      method: 'POST',
      body: { token, password: form.password, phone: form.phone || undefined },
    });
    return setState({ busy: false, error: res.ok ? null : res.error?.message, done: res.ok ? res.data.message : null });
  }

  if (!token) return <p className="mt-6 rounded bg-red-50 p-4 text-red-700">Liên kết thiếu mã lời mời. Hãy mở lại link trong email.</p>;
  if (state.done) return <p className="mt-6 rounded bg-green-50 p-4 text-green-800">{state.done}</p>;

  return (
    <form onSubmit={submit} className="mt-6 space-y-3 rounded-lg bg-white p-5 text-sm shadow-sm">
      <p className="text-moss-900/70">Mật khẩu tối thiểu 8 ký tự, có cả chữ và số. Lời mời chỉ dùng được một lần.</p>
      <input required type="password" aria-label="Mật khẩu" placeholder="Mật khẩu mới" value={form.password} onChange={set('password')} className="w-full rounded border px-2 py-1" />
      <input required type="password" aria-label="Nhập lại mật khẩu" placeholder="Nhập lại mật khẩu" value={form.confirm} onChange={set('confirm')} className="w-full rounded border px-2 py-1" />
      <input aria-label="Số điện thoại" placeholder="Số điện thoại (không bắt buộc)" value={form.phone} onChange={set('phone')} className="w-full rounded border px-2 py-1" />
      {state.error && <p className="text-red-700">{state.error}</p>}
      <button type="submit" disabled={state.busy} className="w-full rounded bg-moss-900 px-3 py-2 text-cream disabled:opacity-50">Kích hoạt</button>
    </form>
  );
}
