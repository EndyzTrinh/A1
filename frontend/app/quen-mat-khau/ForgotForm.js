'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import Field from '@/components/Field';
import { authRequest, emailProblem, passwordProblem } from '@/lib/auth';

function RequestLink() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [state, setState] = useState({ busy: false, done: false, error: null });

  async function submit(e) {
    e.preventDefault();
    const err = emailProblem(email);
    setError(err);
    if (err) return;
    setState({ busy: true, done: false, error: null });
    const res = await authRequest('forgot', { email });
    setState({ busy: false, done: res.ok, error: res.ok ? null : res.error });
  }

  if (state.done) {
    return (
      <div role="status" className="rounded-lg bg-success/10 p-5 text-success">
        Nếu email <strong>{email}</strong> đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu trong vài phút. Liên kết có hiệu lực 30 phút.
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} error={error} />
      {state.error && <p role="alert" className="rounded bg-error/10 p-3 text-sm text-error">{state.error}</p>}
      <button type="submit" disabled={state.busy} className="btn-primary w-full">{state.busy ? 'Đang gửi…' : 'Gửi liên kết'}</button>
      <p className="text-center text-sm"><Link href="/dang-nhap" className="font-semibold text-moss-900 underline">Quay lại đăng nhập</Link></p>
    </form>
  );
}

function ResetPassword({ token }) {
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ busy: false, done: null, error: null });

  async function submit(e) {
    e.preventDefault();
    const errs = { password: passwordProblem(form.password), confirm: form.confirm === form.password ? null : 'Mật khẩu nhập lại không khớp' };
    setErrors(errs);
    if (errs.password || errs.confirm) return;
    setState({ busy: true, done: null, error: null });
    // API đặt lại mật khẩu đã có sẵn (backend auth.routes.js)
    const res = await authRequest('reset', { token, password: form.password });
    setState({ busy: false, done: res.ok ? res.data.message : null, error: res.ok ? null : res.error });
  }

  if (state.done) {
    return (
      <div role="status" className="space-y-4">
        <p className="rounded-lg bg-success/10 p-5 text-success">{state.done}</p>
        <Link href="/dang-nhap" className="btn-primary w-full">Đăng nhập</Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Mật khẩu mới" type="password" autoComplete="new-password" value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} hint="Tối thiểu 8 ký tự, có cả chữ và số" />
      <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={form.confirm}
        onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} />
      {state.error && <p role="alert" className="rounded bg-error/10 p-3 text-sm text-error">{state.error}</p>}
      <button type="submit" disabled={state.busy} className="btn-primary w-full">Đặt mật khẩu mới</button>
    </form>
  );
}

export default function ForgotForm() {
  const token = useSearchParams().get('token');
  return token ? <ResetPassword token={token} /> : <RequestLink />;
}
