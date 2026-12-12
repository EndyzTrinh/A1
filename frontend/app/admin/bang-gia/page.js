import PricingAdmin from './PricingAdmin';

export const metadata = { title: 'Bảng giá, gói giá, dịch vụ thêm – Quản trị Mộc Lam Boutique Hotel' };

// A07 – Quản trị bảng giá phòng và các gói dịch vụ gia tăng (MB01-42, FR06.02–FR06.04, BR11, BR12, BR30)
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-4xl">Bảng giá và dịch vụ</h1>
      <p className="mt-1 text-sm text-moss-900/70">
        Giá đêm = giá cơ bản × (1 + % mùa) × (1 + 15% nếu là đêm thứ Sáu, thứ Bảy). Sửa % mùa, lịch mùa, gói giá và dịch vụ thêm; mọi thay đổi được ghi nhật ký.
      </p>
      <PricingAdmin />
    </div>
  );
}
