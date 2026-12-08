'use client';

import { useState } from 'react';

/** Desktop: cột lọc cố định bên trái. Mobile: nút "Bộ lọc" mở bảng toàn màn hình (Figma P03 Mobile). */
export default function FilterPanel({ count, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="bo-loc"
        className="btn-secondary w-full lg:hidden">
        Bộ lọc{count ? ` (${count})` : ''}
      </button>
      <div id="bo-loc"
        className={`${open ? 'fixed inset-0 z-50 overflow-y-auto bg-ivory p-5' : 'hidden'} lg:static lg:block lg:p-0`}
        role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label="Bộ lọc">
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <p className="font-display text-2xl text-moss-900">Bộ lọc</p>
          <button type="button" onClick={() => setOpen(false)} className="btn-ghost">Đóng</button>
        </div>
        {children}
      </div>
    </>
  );
}
