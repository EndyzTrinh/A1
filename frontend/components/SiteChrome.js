'use client';

import { usePathname } from 'next/navigation';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';
import MobileActionBar from './MobileActionBar';

/** Header + footer cho trang khách; trang quản trị (/admin) dùng khung riêng. */
export default function SiteChrome({ children }) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) {
    return <main id="noi-dung" className="mx-auto max-w-6xl px-4 py-8">{children}</main>;
  }
  // Các bước đặt phòng có thanh đầu trang riêng (bước + đồng hồ giữ phòng)
  if (pathname.startsWith('/dat-phong')) {
    return (
      <>
        <main id="noi-dung">{children}</main>
        <SiteFooter />
      </>
    );
  }
  // Trang chi tiết phòng (/phong/:slug) có thanh giá riêng
  const showBar = pathname === '/' || pathname === '/phong';
  const padBottom = showBar || pathname.startsWith('/phong/');
  return (
    <>
      <SiteHeader />
      <main id="noi-dung">{children}</main>
      <SiteFooter />
      {/* Chừa chỗ để thanh cố định đáy không che footer */}
      {padBottom && <div aria-hidden className="h-16 bg-moss-900 lg:hidden" />}
      {showBar && <MobileActionBar />}
    </>
  );
}
