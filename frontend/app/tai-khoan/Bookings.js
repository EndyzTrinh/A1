'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '@/lib/clientApi';
import { formatVnd } from '@/lib/api';
import { formatStayDate } from '@/lib/stayDates.mjs';
import { BOOKING_TABS, CANCEL_REASONS, cancelFailure, cancelPayload, cancelPolicy, statusBadge } from '@/lib/bookingHistory.mjs';

const TONES = {
  ok: 'bg-success/10 text-success',
  warn: 'bg-warning/10 text-warning',
  bad: 'bg-error/10 text-error',
  neutral: 'bg-cream text-ink-2',
};
const PAGE_SIZE = 5;

// MB01-48 – Tab "Đơn đặt phòng" trong P15 Tài khoản: lịch sử theo 3 tab (UC14) và hủy đơn (UC15).
export default function Bookings() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: 'loading' });
  const [notice, setNotice] = useState(null);
  const [cancelId, setCancelId] = useState(null);

  const load = useCallback(async (tabKey, pageNo) => {
    setState({ status: 'loading' });
    const res = await api('/api/me/bookings', { params: { tab: tabKey, page: pageNo, pageSize: PAGE_SIZE } });
    if (!res.ok) {
      const message = res.status === 403 ? 'Chỉ tài khoản Khách mới có lịch sử đặt phòng.' : res.error?.message || 'Không tải được danh sách đơn';
      setState({ status: 'error', message });
      return;
    }
    setState({ status: 'ready', items: res.data, meta: res.meta });
  }, []);

  useEffect(() => {
    // Gọi API rồi mới cập nhật state, tránh cập nhật đồng bộ trong effect
    Promise.resolve().then(() => load(tab, page));
  }, [tab, page, load]);

  const changeTab = (key) => {
    setTab(key);
    setPage(1);
    setCancelId(null);
    setNotice(null);
  };

  return (
    <div>
      <div role="tablist" aria-label="Lọc đơn đặt phòng" className="flex flex-wrap gap-2">
        {BOOKING_TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => changeTab(t.key)}
            className={`min-h-11 rounded-full border px-4 text-sm ${tab === t.key ? 'border-moss-900 bg-moss-900 font-semibold text-ivory' : 'border-line text-ink-2'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {notice && <p role="status" className="mt-4 rounded border border-success/30 bg-success/10 p-3 text-sm text-success">{notice}</p>}

      <div className="mt-4" aria-live="polite">
        {state.status === 'loading' && <p className="text-ink-2">Đang tải…</p>}
        {state.status === 'error' && (
          <div role="alert" className="text-error">
            <p>{state.message}</p>
            <button type="button" className="btn-secondary mt-3" onClick={() => load(tab, page)}>Thử lại</button>
          </div>
        )}
        {state.status === 'ready' && !state.items.length && (
          <div className="text-ink-2">
            <p>{BOOKING_TABS.find((t) => t.key === tab).empty}</p>
            {tab === 'upcoming' && <Link href="/phong" className="btn-secondary mt-4 inline-flex">Xem phòng nghỉ</Link>}
          </div>
        )}
        {state.status === 'ready' && state.items.length > 0 && (
          <>
            <ul className="space-y-4">
              {state.items.map((b) => (
                <BookingCard key={b.bookingId} booking={b} cancelling={cancelId === b.bookingId}
                  onOpenCancel={() => { setCancelId(b.bookingId); setNotice(null); }}
                  onCloseCancel={() => setCancelId(null)}
                  onCancelled={(code) => { setCancelId(null); setNotice(`Đã hủy đơn ${code}.`); load(tab, page); }} />
              ))}
            </ul>
            {state.meta.totalPages > 1 && (
              <nav aria-label="Phân trang đơn" className="mt-6 flex items-center justify-between gap-3">
                <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
                <span className="text-sm text-ink-2">Trang {state.meta.page}/{state.meta.totalPages}</span>
                <button type="button" className="btn-secondary" disabled={page >= state.meta.totalPages} onClick={() => setPage(page + 1)}>Sau</button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function BookingCard({ booking: b, cancelling, onOpenCancel, onCloseCancel, onCancelled }) {
  const badge = statusBadge(b);
  const refunded = b.status === 'cancelled' && b.paymentStatus === 'paid';
  return (
    <li className="rounded-lg border border-line bg-white p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm text-ink-2">Mã đơn</p>
          <h3 className="font-display text-xl font-semibold text-moss-900">{b.code}</h3>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TONES[badge.tone]}`}>{badge.label}</span>
      </div>
      <p className="mt-3 text-ink">{b.rooms.map((r) => r.name).join(', ') || 'Phòng nghỉ'}</p>
      <p className="mt-1 text-sm text-ink-2">{formatStayDate(b.checkIn)} → {formatStayDate(b.checkOut)} · {b.nights} đêm</p>
      <p className="mt-1 text-sm text-ink-2">
        Tổng {formatVnd(b.total)}
        {b.status === 'cancelled' && b.cancelFee > 0 && <> · Phí hủy {formatVnd(b.cancelFee)}</>}
        {refunded && <> · {b.refundAmount > 0 ? `Hoàn ${formatVnd(b.refundAmount)} (đang xử lý)` : 'Không hoàn tiền'}</>}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/dat-phong/xac-nhan?booking=${b.bookingId}`} className="btn-secondary !min-h-10 !px-4 text-sm">Xem chi tiết</Link>
        {b.canCancel && !cancelling && (
          <button type="button" className="btn-ghost !min-h-10 !px-4 text-sm text-error" onClick={onOpenCancel}>Hủy đơn</button>
        )}
      </div>
      {cancelling && <CancelPanel booking={b} onClose={onCloseCancel} onCancelled={onCancelled} />}
    </li>
  );
}

function CancelPanel({ booking: b, onClose, onCancelled }) {
  const uid = useId();
  const [quote, setQuote] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api(`/api/bookings/${b.bookingId}/cancel-quote`).then((res) => {
      if (!alive) return;
      if (res.ok) setQuote(res.data);
      else setLoadError(res.error?.message || 'Không lấy được phí hủy, vui lòng thử lại');
    });
    return () => { alive = false; };
  }, [b.bookingId]);

  async function submit(e) {
    e.preventDefault();
    if (!reason) return setError('Vui lòng chọn lý do hủy');
    setBusy(true);
    setError(null);
    const res = await api(`/api/bookings/${b.bookingId}/cancel`, { method: 'POST', body: cancelPayload({ reason, note, refundAmount: quote.refundAmount }) });
    setBusy(false);
    if (res.ok) return onCancelled(b.code);
    const failure = cancelFailure(res);
    if (failure.requote) setQuote(failure.requote);
    setError(failure.message);
  }

  const policy = quote && cancelPolicy(quote);
  return (
    <form onSubmit={submit} aria-labelledby={`${uid}-title`} className="mt-4 space-y-4 rounded-lg border border-line bg-cream p-4">
      <h4 id={`${uid}-title`} className="font-semibold text-moss-900">Hủy đơn {b.code}?</h4>
      {!quote && !loadError && <p className="text-sm text-ink-2">Đang tính phí hủy…</p>}
      {loadError && <p role="alert" className="text-sm text-error">{loadError}</p>}
      {quote && (
        <div className="space-y-1 text-sm text-ink-2" aria-live="polite">
          <p className={policy.free ? 'font-semibold text-success' : 'font-semibold text-warning'}>{policy.text}</p>
          <p>{quote.paidAmount > 0 && <>Đã thanh toán: {formatVnd(quote.paidAmount)} · </>}Phí hủy: {formatVnd(quote.cancelFee)}</p>
          {quote.paidAmount > 0 ? (
            <p className="font-semibold text-moss-900">Tiền hoàn dự kiến: {formatVnd(quote.refundAmount)}</p>
          ) : (
            quote.cancelFee > 0 && <p className="font-semibold text-moss-900">Khách sạn sẽ thu phí hủy khi bạn đến hoặc theo thông báo của lễ tân.</p>
          )}
        </div>
      )}
      <div>
        <label htmlFor={`${uid}-reason`} className="label">Lý do hủy</label>
        <select id={`${uid}-reason`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} required>
          <option value="">Chọn lý do</option>
          {CANCEL_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${uid}-note`} className="label">Ghi chú (không bắt buộc)</label>
        <textarea id={`${uid}-note`} className="field" rows={2} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary !bg-error" disabled={!quote || busy}>{busy ? 'Đang hủy…' : 'Xác nhận hủy đơn'}</button>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Giữ đơn</button>
      </div>
    </form>
  );
}
