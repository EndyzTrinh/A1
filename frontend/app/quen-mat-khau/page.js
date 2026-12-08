import { Suspense } from 'react';
import AuthShell from '@/components/AuthShell';
import ForgotForm from './ForgotForm';

export const metadata = { title: 'Quên mật khẩu – Mộc Lam Boutique Hotel' };

// P14 – Quên mật khẩu / Đặt lại mật khẩu (MB01-36). Có ?token= thì hiện form đặt mật khẩu mới.
export default function ForgotPage() {
  return (
    <AuthShell title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.">
      <Suspense><ForgotForm /></Suspense>
    </AuthShell>
  );
}
