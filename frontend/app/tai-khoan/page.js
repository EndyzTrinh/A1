import Account from './Account';

export const metadata = { title: 'Tài khoản của tôi – Mộc Lam Boutique Hotel' };

// P15 – Tài khoản của tôi: phần Hồ sơ (MB01-36). Đơn đặt phòng & Yêu thích làm ở Sprint sau.
export default function AccountPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-[36px] font-semibold text-moss-900 md:text-[48px]">Tài khoản của tôi</h1>
      <Account />
    </div>
  );
}
