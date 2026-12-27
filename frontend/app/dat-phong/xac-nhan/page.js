'use client';

// P11 – Đặt phòng bước 4: xác nhận đặt phòng, hiển thị mã đơn và chi tiết đơn (MB01-46).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import BookingShell from '@/components/BookingShell';
import CartSummary from '@/components/CartSummary';
import { api } from '@/lib/clientApi';
import { cartHeaders, loadBookingRef } from '@/lib/bookingCart';
import { bookingNotice } from '@/lib/cart.mjs';

const METHODS = { vnpay: 'VNPay', momo: 'MoMo', pay_at_hotel: 'Trả tại khách sạn' };
const NO_TIMER = { status: 'ready', seconds: null };

export default function BookingConfirmationPage() {
  const [state, setState] = useState({ status: 'loading', booking: null });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Từ tab Đơn đặt phòng: ?booking=ID, chủ đơn đã đăng nhập đọc bằng Access Token. Không có thì lấy đơn vừa đặt.
    const fromList = Number(new URLSearchParams(window.location.search).get('booking'));
    const ref = Number.isInteger(fromList) && fromList > 0 ? { bookingId: fromList } : loadBookingRef();
    const load = ref
      ? api(`/api/bookings/${ref.bookingId}`, { headers: cartHeaders(ref) }).then((res) =>
          res.ok ? { status: 'ready', booking: res.data } : { status: 'error', booking: null, message: res.error?.message },
        )
      : Promise.resolve({ status: 'empty', booking: null });
    load.then(setState);
  }, []);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.booking.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const { status, booking } = state;
  const hold = status === 'ready' ? NO_TIMER : { status, seconds: null, message: state.message };
  const notice = booking && bookingNotice(booking);

  return (
    <BookingShell step={3} title={notice?.title || 'Xác nhận đặt phòng'} hold={hold} aside={booking && <CartSummary cart={booking} />}>
      {booking && (
        <div role="status" className="mt-4 space-y-5">
          <div className="rounded-lg border border-line bg-ivory p-5">
            <p className="text-sm text-ink-2">Mã đơn của bạn</p>
            <p className="mt-1 flex flex-wrap items-center gap-3">
              <strong className="font-display text-3xl text-moss-900">{booking.code}</strong>
              <button type="button" onClick={copyCode} className="btn-secondary">{copied ? 'Đã sao chép' : 'Sao chép mã'}</button>
            </p>
          </div>
          <p>{notice.text}</p>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-ink-2">Người đặt</dt><dd>{booking.guest.fullName}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-2">Email</dt><dd>{booking.guest.email}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-2">Số điện thoại</dt><dd>{booking.guest.phone}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink-2">Thanh toán</dt><dd>{METHODS[booking.paymentMethod]}</dd></div>
            {booking.specialRequests && (
              <div className="flex justify-between gap-4"><dt className="text-ink-2">Yêu cầu đặc biệt</dt><dd className="text-right">{booking.specialRequests}</dd></div>
            )}
          </dl>
          <Link href="/" className="btn-primary inline-flex">Về trang chủ</Link>
        </div>
      )}
    </BookingShell>
  );
}
