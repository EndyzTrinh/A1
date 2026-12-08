'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import Field from '@/components/Field';
import { authRequest, emailProblem } from '@/lib/auth';

export default function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/tai-khoan';
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ busy: false, error: null });
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };

  async function submit(e) {
    e.preventDefault();
    const errs = { email: emailProblem(form.email), password: form.password ? null : 'Vui lòng nhập mật khẩu' };
    setErrors(errs);
    if (errs.email || errs.password) return;
    setState({ busy: true, error: null });
    const res = await authRequest('login', form);
    if (!res.ok) return setState({ busy: false, error: res.error });
    // Chỉ chuyển trong site, tránh open redirect
    return router.push(next.startsWith('/') && !next.startsWith('//') ? next : '/tai-khoan');
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
      <Field label="Mật khẩu" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} />
      <div className="flex justify-end">
        <Link href="/quen-mat-khau" className="text-sm font-semibold text-moss-900 underline-offset-4 hover:underline">Quên mật khẩu?</Link>
      </div>
      {state.error && <p role="alert" className="rounded bg-error/10 p-3 text-sm text-error">{state.error}</p>}
      <button type="submit" disabled={state.busy} className="btn-primary w-full">{state.busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      <p className="text-center text-sm text-ink-2">
        Chưa có tài khoản? <Link href="/dang-ky" className="font-semibold text-moss-900 underline">Đăng ký</Link>
      </p>
      <p className="text-center text-xs text-ink-2">Không cần tài khoản vẫn đặt phòng được.</p>
    </form>
  );
}
