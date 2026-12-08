'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';

export const NAV = [
  { href: '/', label: 'Trang chủ' },
  { href: '/#cau-chuyen', label: 'Giới thiệu' },
  { href: '/phong', label: 'Phòng nghỉ' },
  { href: '/#tien-ich', label: 'Tiện ích' },
  { href: '/#uu-dai', label: 'Ưu đãi' },
  { href: '/#vi-tri', label: 'Liên hệ' },
];

/**
 * Header/Public (Figma): trong suốt trên hero trang chủ, nền rêu ở các trang khác và khi cuộn.
 * Mobile: logo + nút ☰ mở menu toàn màn hình (Menu/Mobile overlay).
 */
export default function SiteHeader() {
  const pathname = usePathname();
  const overHero = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const solid = !overHero || scrolled;
  return (
    <header
      className={`${overHero ? 'fixed' : 'sticky'} inset-x-0 top-0 z-40 text-cream transition-colors duration-200 ${
        solid ? 'bg-moss-900 shadow-[var(--shadow-1)]' : 'bg-gradient-to-b from-black/50 to-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 md:h-22 md:px-6">
        <Link href="/" aria-label="Mộc Lam Boutique Hotel – Trang chủ" className="flex flex-col font-display text-[26px] leading-none tracking-[0.08em] md:text-[30px]">MỘC LAM<span aria-hidden className="mt-1 font-sans text-[10px] tracking-[0.3em] text-brass-500">BOUTIQUE HOTEL</span></Link>

        <nav aria-label="Menu chính" className="hidden gap-8 text-sm lg:flex">
          {NAV.slice(1).map((n) => (
            <Link key={n.href} href={n.href} className="py-2 hover:text-brass-500">{n.label}</Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/tai-khoan" aria-label="Danh sách yêu thích" className="flex h-11 w-11 items-center justify-center hover:text-brass-500">
            <Icon name="heart" size={22} />
          </Link>
          <Link href="/tai-khoan" aria-label="Tài khoản" className="flex h-11 w-11 items-center justify-center hover:text-brass-500">
            <Icon name="user" size={22} />
          </Link>
          <Link href="/phong" className="btn-primary ml-2">Đặt phòng</Link>
        </div>

        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center lg:hidden"
          aria-label="Mở menu"
          aria-expanded={open}
          aria-controls="menu-mobile"
          onClick={() => setOpen(true)}
        >
          <Icon name="list" size={26} />
        </button>
      </div>

      {open && (
        <div id="menu-mobile" role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex flex-col bg-moss-900 px-5 pb-8 text-cream lg:hidden">
          <div className="flex h-16 items-center justify-between">
            <span className="font-display text-[26px] tracking-[0.08em]">MỘC LAM</span>
            <button type="button" aria-label="Đóng menu" className="flex h-11 w-11 items-center justify-center" onClick={() => setOpen(false)}>
              <Icon name="x" size={26} />
            </button>
          </div>
          <nav aria-label="Menu mobile" className="mt-6 flex flex-col">
            {[...NAV, { href: '/tai-khoan', label: 'Tài khoản' }].map((n) => (
              <Link key={n.href + n.label} href={n.href} onClick={() => setOpen(false)} className="py-2 font-display text-[32px] leading-tight">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto space-y-4">
            <Link href="/phong" onClick={() => setOpen(false)} className="btn-primary w-full">Đặt phòng</Link>
            <p className="text-sm text-cream/70">Hotline 028 xxxx xxxx · Facebook · Instagram · Zalo</p>
          </div>
        </div>
      )}
    </header>
  );
}
