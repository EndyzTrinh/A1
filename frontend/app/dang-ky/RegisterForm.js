'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field from '@/components/Field';
import { authRequest, emailProblem, passwordProblem } from '@/lib/auth';

export default function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '', agree: false });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ busy: false, error: null });
  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
    setErrors({ ...errors, [k]: null });
  };

  async function submit(e) {
    e.preventDefault();
    const errs = {
      fullName: form.fullName.trim() ? null : 'Vui lòng nhập họ tên',
      email: emailProblem(form.email),
      phone: !form.phone || /^(\+84|0)\d{9,10}$/.test(form.phone.replace(/\s/g, '')) ? null : 'Số điện thoại không hợp lệ',
      password: passwordProblem(form.password),
      confirm: form.confirm === form.password ? null : 'Mật khẩu nhập lại không khớp',
      agree: form.agree ? null : 'Vui lòng đồng ý điều khoản',
    };
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setState({ busy: true, error: null });
    const { confirm, agree, ...body } = form;
    const res = await authRequest('register', { ...body, phone: body.phone || undefined });
    if (!res.ok) {
      setErrors({ ...errs, ...res.fieldErrors });
      return setState({ busy: false, error: res.error });
    }
    return router.push(res.data?.accessToken ? '/tai-khoan' : '/dang-nhap');
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Họ và tên" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
      <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
      <Field label="Số điện thoại (không bắt buộc)" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
      <Field label="Mật khẩu" type="password" autoComplete="new-password" value={form.password} onChange={set('password')}
        error={errors.password} hint="Tối thiểu 8 ký tự, có cả chữ và số" />
      <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
      <div>
        <label className="flex min-h-11 items-start gap-3 text-sm text-ink-2">
          <input type="checkbox" checked={form.agree} onChange={set('agree')} className="mt-1 h-5 w-5 accent-moss-900" aria-invalid={errors.agree ? true : undefined} />
          <span>Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật của Mộc Lam Boutique Hotel.</span>
        </label>
        {errors.agree && <p className="mt-1 text-sm text-error">{errors.agree}</p>}
      </div>
      {state.error && <p role="alert" className="rounded bg-error/10 p-3 text-sm text-error">{state.error}</p>}
      <button type="submit" disabled={state.busy} className="btn-primary w-full">{state.busy ? 'Đang tạo tài khoản…' : 'Đăng ký'}</button>
      <p className="text-center text-sm text-ink-2">
        Đã có tài khoản? <Link href="/dang-nhap" className="font-semibold text-moss-900 underline">Đăng nhập</Link>
      </p>
    </form>
  );
}
