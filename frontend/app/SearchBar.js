'use client';

import { useState } from 'react';
import DateRangePicker from '@/components/DateRangePicker';
import { stayError, todayInHotel } from '@/lib/stayDates.mjs';

/**
 * Thanh đặt phòng (Figma): Nhận phòng | Trả phòng | Khách | Kiểm tra phòng trống. Form GET (FR03.01).
 * Desktop một hàng nổi trên hero, mobile xếp dọc. `variant="panel"`: xếp dọc trong khung giá ở trang chi tiết.
 */
export default function SearchBar({ values = {}, floating = false, variant = 'bar', action = '/phong', soldOutDates }) {
  const panel = variant === 'panel';
  const [range, setRange] = useState({ checkin: values.checkin || '', checkout: values.checkout || '' });
  const [error, setError] = useState('');
  const today = todayInHotel();

  function onSubmit(e) {
    const message = stayError(range, today, { required: panel, soldOut: new Set(soldOutDates) });
    if (message) {
      e.preventDefault();
      setError(message);
    }
  }

  const layout = panel
    ? 'grid grid-cols-2 gap-3 text-ink'
    : `grid grid-cols-2 gap-3 rounded-lg bg-ivory p-4 text-ink lg:grid-cols-[2fr_0.7fr_0.7fr_auto] lg:items-end lg:p-5 ${
        floating ? 'shadow-[var(--shadow-2)]' : 'border border-line'
      }`;

  return (
    <form action={action} onSubmit={onSubmit} aria-label="Tìm phòng trống" className={layout}>
      <div className={`col-span-2 grid ${panel ? '' : 'lg:col-span-1'}`}>
        <DateRangePicker
          range={range}
          today={today}
          stacked={panel}
          soldOutDates={soldOutDates}
          invalid={Boolean(error)}
          onChange={(next) => {
            setRange(next);
            setError('');
          }}
        />
      </div>
      <label className="label">
        Người lớn
        <input type="number" name="adults" min="1" max="20" defaultValue={values.adults || 2} className="field" />
      </label>
      <label className="label">
        Trẻ em
        <input type="number" name="children" min="0" max="20" defaultValue={values.children || 0} className="field" />
      </label>
      <button type="submit" className={panel ? 'btn-secondary col-span-2' : 'btn-primary col-span-2 lg:col-span-1'}>
        Kiểm tra phòng trống
      </button>
      {error && (
        <p role="alert" className={`col-span-2 text-sm text-error ${panel ? '' : 'lg:col-span-4'}`}>
          {error}
        </p>
      )}
    </form>
  );
}
