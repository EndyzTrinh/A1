'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { addDays, addMonths, diffDays, formatStayDate, isSelectable, monthGrid, pickDate } from '@/lib/stayDates.mjs';

const HEADINGS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const ARROWS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const FIELDS = [
  ['checkin', 'Nhận phòng'],
  ['checkout', 'Trả phòng'],
];
const monthTitle = (month) => `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

/**
 * MB01-40: chọn ngày nhận và trả phòng trên lịch (một tháng ở mobile, hai tháng từ md).
 * Giá trị đi vào form qua hai input ẩn `checkin`, `checkout`. `stacked` xếp dọc cho cột hẹp.
 * Phím mũi tên chuyển ngày, Esc đóng lịch. `soldOutDates`: các đêm hết phòng của hạng phòng đang xem, bị khóa như ngày quá khứ.
 */
export default function DateRangePicker({ range, onChange, today, invalid, stacked = false, soldOutDates = [] }) {
  const soldOut = useMemo(() => new Set(soldOutDates), [soldOutDates]);
  const [active, setActive] = useState(null); // ô đang chọn; null là lịch đóng
  const [month, setMonth] = useState(today.slice(0, 7));
  const [cursor, setCursor] = useState(today); // ngày nhận tiêu điểm bàn phím
  const root = useRef(null);
  const triggers = useRef({});
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!active) return undefined;
    const outside = (e) => !root.current.contains(e.target) && setActive(null);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [active]);

  useEffect(() => {
    if (!active || !moveFocus.current) return;
    moveFocus.current = false;
    // Tháng thứ hai bị ẩn ở mobile, nên lấy nút đang hiển thị
    const buttons = [...root.current.querySelectorAll(`[data-date="${cursor}"]`)];
    buttons.find((b) => b.offsetParent)?.focus();
  }, [active, cursor, month]);

  function open(field) {
    const start = range[field] || range.checkin || today;
    const day = start < today ? today : start;
    setActive(field);
    setMonth(day.slice(0, 7));
    setCursor(day);
    moveFocus.current = true;
  }

  function close() {
    const field = active;
    setActive(null);
    triggers.current[field]?.focus();
  }

  function select(date) {
    const result = pickDate(range, date, active, soldOut);
    onChange(result.range);
    setCursor(date);
    if (result.next) {
      setActive(result.next);
      moveFocus.current = true;
    } else close();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    const step = ARROWS[e.key];
    if (!step || !e.target.dataset.date) return;
    e.preventDefault();
    const next = addDays(e.target.dataset.date, step);
    if (next < today) return;
    if (next.slice(0, 7) !== month && next.slice(0, 7) !== addMonths(month, 1)) setMonth(next.slice(0, 7));
    setCursor(next);
    moveFocus.current = true;
  }

  function day(date) {
    const enabled = isSelectable(date, range, active, today, soldOut);
    const edge = date === range.checkin || date === range.checkout;
    const inside = range.checkin && range.checkout && date > range.checkin && date < range.checkout;
    return (
      <button
        type="button"
        data-date={date}
        // aria-disabled thay vì disabled để bàn phím vẫn đi qua được ngày không chọn được
        aria-disabled={!enabled || undefined}
        aria-pressed={edge}
        aria-label={soldOut.has(date) ? `${formatStayDate(date)}, hết phòng` : formatStayDate(date)}
        title={soldOut.has(date) ? 'Hết phòng' : undefined}
        tabIndex={date === cursor ? 0 : -1}
        onClick={() => enabled && select(date)}
        className={`h-10 w-full rounded text-sm outline-none focus-visible:ring-2 focus-visible:ring-moss-900 ${
          edge ? 'bg-moss-900 font-semibold text-ivory' : inside ? 'bg-cream text-moss-900' : ''
        } ${enabled ? 'cursor-pointer hover:ring-1 hover:ring-brass-700' : 'cursor-default text-disabled line-through'}`}
      >
        {Number(date.slice(8))}
      </button>
    );
  }

  const nights = range.checkin && range.checkout ? diffDays(range.checkin, range.checkout) : 0;

  return (
    <div ref={root} className={`relative col-span-2 grid gap-3 ${stacked ? '' : 'sm:grid-cols-2'}`} onKeyDown={active ? onKeyDown : undefined}>
      {FIELDS.map(([field, label]) => (
        <div key={field}>
          <span id={`${field}-label`} className="label">
            {label}
          </span>
          <button
            type="button"
            ref={(el) => {
              triggers.current[field] = el;
            }}
            aria-haspopup="dialog"
            aria-expanded={active === field}
            aria-describedby={`${field}-label`}
            data-invalid={invalid || undefined}
            onClick={() => (active === field ? setActive(null) : open(field))}
            className={`field text-left data-invalid:border-error ${active === field ? 'border-moss-900 shadow-[var(--shadow-1)]' : ''}`}
          >
            {formatStayDate(range[field]) || <span className="text-ink-2">Chọn ngày</span>}
          </button>
          <input type="hidden" name={field} value={range[field]} />
        </div>
      ))}

      {active && (
        <div
          role="dialog"
          aria-label={active === 'checkin' ? 'Chọn ngày nhận phòng' : 'Chọn ngày trả phòng'}
          className={`absolute left-0 top-full z-40 mt-2 w-full min-w-[280px] rounded-lg border border-line bg-ivory p-4 text-ink shadow-[var(--shadow-3)] ${
            stacked ? '' : 'md:w-[620px]'
          }`}
        >
          <div className="flex items-center justify-between">
            <button type="button" className="btn-ghost" aria-label="Tháng trước" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(addMonths(month, -1))}>
              <Icon name="caretLeft" />
            </button>
            <p className="text-sm font-semibold text-moss-900" aria-live="polite">
              {active === 'checkin' ? 'Chọn ngày nhận phòng' : 'Chọn ngày trả phòng'}
            </p>
            <button type="button" className="btn-ghost" aria-label="Tháng sau" onClick={() => setMonth(addMonths(month, 1))}>
              <Icon name="caretRight" />
            </button>
          </div>
          <div className={`mt-2 grid gap-6 ${stacked ? '' : 'md:grid-cols-2'}`}>
            {[month, addMonths(month, 1)].map((m, i) => (
              <table key={m} className={`w-full table-fixed text-center ${i ? (stacked ? 'hidden' : 'hidden md:table') : ''}`}>
                <caption className="pb-2 font-semibold text-moss-900">{monthTitle(m)}</caption>
                <thead>
                  <tr>
                    {HEADINGS.map((h) => (
                      <th key={h} scope="col" className="py-1 text-xs font-medium text-ink-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {monthGrid(m).map((week, w) => (
                    <tr key={w}>
                      {week.map((date, d) => (
                        <td key={date || d} className="p-0.5">
                          {date && day(date)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm text-ink-2">
            <span>{nights ? `${nights} đêm` : 'Tối đa 30 đêm mỗi đơn'}</span>
            <button type="button" className="btn-ghost" onClick={close}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
