import Link from 'next/link';
import Icon from './Icon';

/** Thanh hành động cố định đáy màn hình mobile (Figma P01 Mobile): Gọi | Đặt phòng. */
export default function MobileActionBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-line bg-ivory pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-2)] lg:hidden">
      <a href="tel:028xxxxxxxx" className="flex min-h-14 items-center justify-center gap-2 text-[15px] font-semibold text-moss-900">
        <Icon name="phone" /> Gọi
      </a>
      <Link href="/phong" className="flex min-h-14 items-center justify-center bg-brass-700 text-[15px] font-semibold text-white">
        Đặt phòng
      </Link>
    </div>
  );
}
