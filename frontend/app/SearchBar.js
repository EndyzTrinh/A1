'use client';

import { useState } from 'react';

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Booking bar (Figma): Nhận phòng | Trả phòng | Khách | Kiểm tra phòng trống.
 * Desktop một hàng nổi trên hero, mobile xếp dọc. Form GET tới /phong (FR03.01).
 */
export default function SearchBar({ values = {}, floating = false }) {
  const [checkin, setCheckin] = useState(values.checkin || '');
  const [checkout, setCheckout] = useState(values.checkout || '');
  const [error, setError] = useState('');

  function onSubmit(e) {
    if (checkin && checkout && checkout <= checkin) {
      e.preventDefault();
      setError('Ngày trả phòng phải sau ngày nhận phòng');
    } else if (Boolean(checkin) !== Boolean(checkout)) {
      e.preventDefault();
      setError('Vui lòng chọn cả ngày nhận và ngày trả phòng');
    }
  }

  return (
    <form
      action="/phong"
      onSubmit={onSubmit}
      aria-label="Tìm phòng trống"
      className={`grid grid-cols-2 gap-3 rounded-lg bg-ivory p-4 text-ink lg:grid-cols-[1fr_1fr_0.7fr_0.7fr_auto] lg:items-end lg:p-5 ${
        floating ? 'shadow-[var(--shadow-2)]' : 'border border-line'
      }`}
    >
      <label className="label col-span-2 sm:col-span-1">Nhận phòng
        <input type="date" name="checkin" min={today()} value={checkin}
          onChange={(e) => { setCheckin(e.target.value); setError(''); if (!checkout || checkout <= e.target.value) setCheckout(plusDays(e.target.value, 1)); }}
          className="field" />
      </label>
      <label className="label col-span-2 sm:col-span-1">Trả phòng
        <input type="date" name="checkout" min={checkin ? plusDays(checkin, 1) : today()} value={checkout}
          onChange={(e) => { setCheckout(e.target.value); setError(''); }} className="field" aria-invalid={Boolean(error) || undefined} />
      </label>
      <label className="label">Người lớn
        <input type="number" name="adults" min="1" max="20" defaultValue={values.adults || 2} className="field" />
      </label>
      <label className="label">Trẻ em
        <input type="number" name="children" min="0" max="20" defaultValue={values.children || 0} className="field" />
      </label>
      <button type="submit" className="btn-primary col-span-2 lg:col-span-1">Kiểm tra phòng trống</button>
      {error && <p role="alert" className="text-sm text-error col-span-2 lg:col-span-5">{error}</p>}
    </form>
  );
}
