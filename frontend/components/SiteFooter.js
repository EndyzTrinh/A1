import Link from 'next/link';

const COLUMNS = [
  {
    title: 'Khám phá',
    links: [['/#cau-chuyen', 'Giới thiệu'], ['/phong', 'Phòng nghỉ'], ['/#tien-ich', 'Tiện ích'], ['/#uu-dai', 'Ưu đãi']],
  },
  {
    title: 'Tài khoản',
    links: [['/dang-nhap', 'Đăng nhập'], ['/dang-ky', 'Đăng ký'], ['/tai-khoan', 'Tài khoản của tôi']],
  },
];

/** Footer: Desktop 4 cột · Mobile accordion (dùng <details>, không cần JavaScript). */
export default function SiteFooter() {
  return (
    <footer className="bg-moss-900 text-cream">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-12 md:px-6 lg:grid-cols-4 lg:py-16">
        <div>
          <p className="font-display text-[26px] tracking-[0.08em]">THE MYST</p>
          <p className="mt-3 text-sm text-cream/80">Một góc Đông Dương giữa lòng Sài Gòn.</p>
          <p className="mt-1 text-sm text-cream/80">Thanh toán VNPay · MoMo · Visa</p>
        </div>
        {COLUMNS.map((c) => (
          <details key={c.title} className="group border-b border-cream/15 lg:border-0" open>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold lg:pointer-events-none">
              {c.title}
              <span aria-hidden className="text-xl transition group-open:rotate-45 lg:hidden">+</span>
            </summary>
            <ul className="pb-4 text-sm text-cream/80">
              {c.links.map(([href, label]) => (
                <li key={label}><Link href={href} className="inline-flex min-h-11 items-center hover:text-brass-500">{label}</Link></li>
              ))}
            </ul>
          </details>
        ))}
        <div id="lien-he" className="text-sm text-cream/80">
          <p className="font-semibold text-cream">Ghé thăm The Myst Dong Khoi</p>
          <p className="mt-3">Đường Đồng Khởi, Quận 1, TP. Hồ Chí Minh</p>
          <p>Hotline 028 xxxx xxxx · Lễ tân 24/7</p>
        </div>
      </div>
      <p className="border-t border-cream/10 py-5 text-center text-xs text-cream/60">
        © 2027 The Myst Dong Khoi · Đồ án QLDA CNTT – Nhóm 8 SCD · HUTECH
      </p>
    </footer>
  );
}
