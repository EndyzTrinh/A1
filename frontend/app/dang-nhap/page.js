import { Suspense } from 'react';
import AuthShell from '@/components/AuthShell';
import LoginForm from './LoginForm';

export const metadata = { title: 'Đăng nhập – Mộc Lam Boutique Hotel' };

// P14 – Đăng nhập (MB01-36)
export default function LoginPage() {
  return (
    <AuthShell title="Đăng nhập" subtitle="Xem đơn đặt phòng, lưu phòng yêu thích và đặt nhanh hơn.">
      <Suspense><LoginForm /></Suspense>
    </AuthShell>
  );
}
