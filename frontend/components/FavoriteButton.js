'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { canUseFavorites, loadFavorites, onFavoritesChange, toggleFavorite } from '@/lib/favorites';

// MB01-43: nút tim lưu hạng phòng yêu thích (P03, P04). Chưa đăng nhập thì chuyển sang trang Đăng nhập.
export default function FavoriteButton({ roomTypeId, roomName, className = '' }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    loadFavorites().then((set) => alive && setSaved(set.has(roomTypeId)));
    const off = onFavoritesChange((set) => setSaved(set.has(roomTypeId)));
    return () => { alive = false; off(); };
  }, [roomTypeId]);

  async function click() {
    if (!canUseFavorites()) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await toggleFavorite(roomTypeId, saved);
    setBusy(false);
    if (!res.ok) setError(res.error);
  }

  const label = saved ? `Bỏ ${roomName} khỏi danh sách yêu thích` : `Lưu ${roomName} vào danh sách yêu thích`;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={click}
        disabled={busy}
        aria-pressed={saved}
        aria-label={label}
        title={saved ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
        className={`grid h-11 w-11 place-items-center rounded-full border border-line bg-ivory/90 transition hover:border-brass-500 disabled:opacity-60 ${saved ? 'text-terracotta' : 'text-moss-900'}`}
      >
        <Icon name={saved ? 'heart-fill' : 'heart'} size={22} />
      </button>
      {error && <span role="alert" className="text-xs text-error">{error}</span>}
    </span>
  );
}
