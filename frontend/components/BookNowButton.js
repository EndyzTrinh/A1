'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bookRoom } from '@/lib/bookingCart';

/** Nút "Đặt ngay" ở trang chi tiết phòng: tạo giỏ (giữ phòng 10 phút) rồi sang bước chọn gói giá. */
export default function BookNowButton({ roomTypeSlug, stay, ready }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onClick() {
    setBusy(true);
    setError('');
    const res = await bookRoom({
      checkIn: stay.checkin,
      checkOut: stay.checkout,
      room: { roomTypeSlug, adults: Number(stay.adults || 2), children: Number(stay.children || 0) },
    });
    if (res.ok) return router.push('/dat-phong');
    setError(res.error?.message || 'Không giữ được phòng, vui lòng thử lại');
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="btn-primary mt-4 w-full" disabled={!ready || busy} onClick={onClick}>
        {busy ? 'Đang giữ phòng…' : 'Đặt ngay'}
      </button>
      <p className="mt-2 text-xs text-ink-2">
        {ready ? 'Phòng được giữ 10 phút để bạn hoàn tất đặt phòng.' : 'Chọn ngày còn phòng và số khách phù hợp để đặt.'}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
    </>
  );
}
