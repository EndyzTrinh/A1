'use client';

// P10 – Đặt phòng bước 2: xem lại giỏ (MB01-44) và thông tin người đặt, tạo đơn bằng API MB01-105.
import { useState } from 'react';
import Link from 'next/link';
import BookingShell from '@/components/BookingShell';
import CartSummary from '@/components/CartSummary';
import useCart from '@/components/useCart';
import { api } from '@/lib/clientApi';
import { cartHeaders, clearCartRef, loadCartRef } from '@/lib/bookingCart';
import { formatVnd } from '@/lib/api';

const PAYMENTS = [
  ['vnpay', 'VNPay'],
  ['momo', 'MoMo'],
  ['pay_at_hotel', 'Trả tại khách sạn'],
];

function Field({ name, label, ...props }) {
  return (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      <input id={name} name={name} className="field w-full" required {...props} />
    </div>
  );
}

function Done({ booking }) {
  const confirmed = booking.status === 'confirmed';
  return (
    <div role="status" className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="font-display text-3xl text-moss-900">{confirmed ? 'Đặt phòng đã được xác nhận' : 'Đơn đang chờ thanh toán'}</h1>
      <p className="mt-3">Mã đơn của bạn: <strong className="text-lg">{booking.code}</strong></p>
      <p className="mt-2 text-ink-2">
        Tổng cộng {formatVnd(booking.pricing.total)}.{' '}
        {confirmed
          ? 'Bạn thanh toán khi đến khách sạn.'
          : 'Thanh toán trực tuyến chưa mở; phòng được giữ đến hết thời gian giữ chỗ. Gọi 028 xxxx xxxx nếu cần hỗ trợ.'}
      </p>
      <Link href="/" className="btn-primary mt-6 inline-flex">Về trang chủ</Link>
    </div>
  );
}

export default function GuestInfoPage() {
  const hold = useCart();
  const { cart } = hold;
  const ready = hold.status === 'ready';
  const [booking, setBooking] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const ref = loadCartRef();
    setSending(true);
    setError(null);
    const res = await api('/api/bookings', {
      method: 'POST',
      headers: cartHeaders(ref),
      body: {
        cartId: cart.cartId,
        guest: { fullName: form.fullName, email: form.email, phone: form.phone },
        paymentMethod: form.paymentMethod,
        specialRequests: form.specialRequests,
      },
    });
    setSending(false);
    if (!res.ok) return setError(res.error?.message || 'Không tạo được đơn, vui lòng thử lại');
    clearCartRef();
    setBooking(res.data);
  }

  if (booking) return <Done booking={booking} />;

  return (
    <BookingShell step={1} title="Thông tin người đặt" hold={hold} aside={ready && <CartSummary cart={cart} />}>
      {ready && (
        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <Field name="fullName" label="Họ và tên" autoComplete="name" minLength={2} maxLength={120} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="email" label="Email" type="email" autoComplete="email" maxLength={255} />
            <Field name="phone" label="Số điện thoại" type="tel" autoComplete="tel" maxLength={25} />
          </div>
          <div>
            <label htmlFor="specialRequests" className="label">Yêu cầu đặc biệt (không bắt buộc)</label>
            <textarea id="specialRequests" name="specialRequests" maxLength={500} rows={3} className="field w-full" />
          </div>
          <fieldset>
            <legend className="label">Phương thức thanh toán</legend>
            {PAYMENTS.map(([value, label]) => {
              const off = value === 'pay_at_hotel' && !cart.allowPayAtHotel;
              return (
                <label key={value} className={`flex items-center gap-2 py-1 ${off ? 'text-ink-2' : ''}`}>
                  <input type="radio" name="paymentMethod" value={value} defaultChecked={value === 'vnpay'} disabled={off} className="accent-moss-900" />
                  {label}{off ? ' (gói giá đã chọn không hỗ trợ)' : ''}
                </label>
              );
            })}
          </fieldset>
          {error && <p role="alert" className="text-sm text-error">{error}</p>}
          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <Link href="/dat-phong" className="btn-secondary">Quay lại</Link>
            <button type="submit" className="btn-primary" disabled={sending || hold.busy}>{sending ? 'Đang tạo đơn…' : 'Đặt phòng'}</button>
          </div>
        </form>
      )}
    </BookingShell>
  );
}
