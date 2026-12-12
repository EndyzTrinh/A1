'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import RoomImage from '@/components/RoomImage';
import { api } from '@/lib/clientApi';
import { formatVnd } from '@/lib/api';
import { canUseFavorites, onFavoritesChange, toggleFavorite } from '@/lib/favorites';

// MB01-43 – Tab "Yêu thích" trong P15 Tài khoản: danh sách hạng phòng đã lưu (FR09.04).
export default function Favorites() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    const res = await api('/api/me/favorites');
    if (!res.ok) {
      setError(res.status === 404 ? 'Máy chủ chưa có API yêu thích, hãy cập nhật backend.' : res.error?.message || 'Không tải được danh sách');
      setItems([]);
      return;
    }
    setItems(res.data);
  }

  useEffect(() => {
    if (!canUseFavorites()) {
      setItems([]);
      setError('Chỉ tài khoản Khách mới lưu được hạng phòng yêu thích.');
      return undefined;
    }
    load();
    return onFavoritesChange(() => load());
  }, []);

  if (items === null) return <p className="text-ink-2">Đang tải…</p>;
  if (error) return <p role="alert" className="text-error">{error}</p>;
  if (!items.length) {
    return (
      <div className="text-ink-2">
        <p>Bạn chưa lưu hạng phòng nào. Bấm biểu tượng trái tim ở trang Phòng nghỉ để lưu lại.</p>
        <Link href="/phong" className="btn-secondary mt-4 inline-flex">Xem phòng nghỉ</Link>
      </div>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {items.map((f) => (
        <li key={f.roomTypeId} className="overflow-hidden rounded-lg border border-line bg-white">
          <Link href={`/phong/${f.slug}`} className="block aspect-[4/3]" tabIndex={-1} aria-hidden>
            <RoomImage src={f.coverImage} alt="" />
          </Link>
          <div className="p-4">
            <h3 className="font-display text-xl font-semibold text-moss-900"><Link href={`/phong/${f.slug}`}>{f.name}</Link></h3>
            <p className="mt-1 text-sm text-ink-2">{f.areaM2} m² · {f.capacity.adults} người lớn · Từ {formatVnd(f.priceFrom)}/đêm</p>
            <div className="mt-3 flex gap-2">
              <Link href={`/phong/${f.slug}`} className="btn-primary !min-h-10 !px-4 text-sm">Đặt phòng</Link>
              <button type="button" className="btn-ghost !min-h-10 !px-3 text-sm" onClick={() => toggleFavorite(f.roomTypeId, true)}>
                Bỏ yêu thích
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
