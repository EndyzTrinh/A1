import Link from 'next/link';
import './globals.css';

export const metadata = {
  title: 'Mộc Lam Boutique Hotel – Đặt phòng trực tiếp',
  description: 'Website đặt phòng trực tiếp khách sạn boutique tích hợp trợ lý AI (Nhóm 8 SCD)',
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body className="min-h-screen">
        <header className="bg-moss-900 text-cream">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <Link href="/" className="font-display text-2xl tracking-wide">Mộc Lam</Link>
            <nav className="flex gap-6 text-sm">
              <Link href="/phong">Phòng nghỉ</Link>
              <Link href="/phong" className="rounded bg-brass-500 px-3 py-1 text-moss-900">Đặt phòng</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="mt-16 bg-moss-900 py-8 text-center text-sm text-cream/80">
          Đồ án QLDA CNTT – Nhóm 8 SCD · HUTECH
        </footer>
      </body>
    </html>
  );
}
