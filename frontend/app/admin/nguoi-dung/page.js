import UsersAdmin from './UsersAdmin';

export const metadata = { title: 'Người dùng và phân quyền – Quản trị Mộc Lam Boutique Hotel' };

// A10 – Quản trị người dùng và phân quyền 3 vai trò (MB01-39, FR01.06, FR01.07, BR05; API MB01-86)
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-4xl">Người dùng và phân quyền</h1>
      <p className="mt-1 text-sm text-moss-900/70">
        Mời nhân viên, đổi vai trò Lễ tân / Quản trị viên, khóa hoặc mở khóa tài khoản, đặt lại mật khẩu và xem ma trận quyền.
      </p>
      <UsersAdmin />
    </div>
  );
}
