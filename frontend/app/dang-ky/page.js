import AuthShell from '@/components/AuthShell';
import RegisterForm from './RegisterForm';

export const metadata = { title: 'Đăng ký – Mộc Lam Boutique Hotel' };

// P14 – Đăng ký (MB01-36)
export default function RegisterPage() {
  return (
    <AuthShell title="Tạo tài khoản" subtitle="Nhận ưu đãi thành viên và quản lý đơn đặt phòng dễ dàng.">
      <RegisterForm />
    </AuthShell>
  );
}
