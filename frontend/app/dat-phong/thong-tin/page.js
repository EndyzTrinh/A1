'use client';

// P10 – Đặt phòng bước 2: xem lại giỏ (MB01-44) và thông tin người đặt, tạo đơn bằng API MB01-105,
// rồi chuyển sang màn xác nhận (MB01-46).
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import BookingShell from '@/components/BookingShell';
import CartSummary from '@/components/CartSummary';
import useCart from '@/components/useCart';
import { api } from '@/lib/clientApi';
import { cartHeaders, clearCartRef, loadCartRef, saveBookingRef } from '@/lib/bookingCart';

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

export default function GuestInfoPage() {
  const hold = useCart();
  const { cart } = hold;
  const ready = hold.status === 'ready';
  const router = useRouter();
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
    saveBookingRef({ bookingId: res.data.bookingId, cartToken: ref?.cartToken });
    clearCartRef();
    router.replace('/dat-phong/xac-nhan');
  }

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
