import { Be_Vietnam_Pro, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import SiteChrome from '@/components/SiteChrome';

// Font tự host qua next/font, có bộ ký tự tiếng Việt (đặc tả 3.2)
const display = Cormorant_Garamond({ subsets: ['vietnamese', 'latin'], weight: ['500', '600'], style: ['normal', 'italic'], variable: '--font-cormorant', display: 'swap' });
const sans = Be_Vietnam_Pro({ subsets: ['vietnamese', 'latin'], weight: ['400', '500', '600'], variable: '--font-be-vietnam', display: 'swap' });

export const metadata = {
  title: 'Mộc Lam Boutique Hotel – Đặt phòng trực tiếp',
  description: 'Website đặt phòng trực tiếp khách sạn boutique tích hợp trợ lý AI (Nhóm 8 SCD)',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#23322d' };

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-screen">
        <a href="#noi-dung" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-ivory focus:p-3">
          Bỏ qua đến nội dung chính
        </a>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
