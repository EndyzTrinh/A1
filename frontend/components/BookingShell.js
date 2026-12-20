'use client';

import Link from 'next/link';
import { formatCountdown, holdPhase } from '@/lib/cart.mjs';

const STEPS = ['Gói giá', 'Thông tin', 'Thanh toán', 'Kết quả'];

/** Khung các bước đặt phòng (P09, P10): thanh bước, đồng hồ giữ phòng và thông báo khi không còn giỏ. */
export default function BookingShell({ step, title, hold, children, aside }) {
  const { status, seconds, message, error } = hold;
  const phase = status === 'ready' && seconds != null ? holdPhase(seconds) : null;
  return (
    <>
      <header className="sticky top-0 z-30 bg-moss-900 text-cream">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="font-display text-2xl uppercase">Mộc Lam</Link>
          <ol aria-label="Các bước đặt phòng" className="order-last flex w-full justify-between gap-2 text-sm lg:order-none lg:w-auto lg:gap-4">
            {STEPS.map((label, i) => (
              <li key={label} aria-current={i === step ? 'step' : undefined} className={i === step ? 'font-semibold' : 'opacity-75'}>
                {i + 1} {label}
              </li>
            ))}
          </ol>
          {phase && (
            <p role="timer" aria-label="Thời gian giữ phòng còn lại"
              className={`rounded px-3 py-1 text-sm font-semibold ${phase === 'warning' ? 'bg-warning text-moss-900' : 'bg-ivory text-moss-900'}`}>
              Giữ phòng {formatCountdown(seconds)}
            </p>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-[1200px] px-4 py-8 lg:py-12">
        {status === 'loading' && <p role="status">Đang tải giỏ đặt phòng…</p>}
        {(status === 'empty' || status === 'expired' || status === 'error') && (
          <div role="alert" className="mx-auto max-w-xl rounded-lg border border-line bg-ivory p-6 text-center">
            <h1 className="font-display text-3xl text-moss-900">
              {status === 'expired' ? 'Đã hết thời gian giữ phòng' : status === 'error' ? 'Có lỗi xảy ra' : 'Giỏ đặt phòng trống'}
            </h1>
            <p className="mt-3 text-ink-2">
              {status === 'expired' ? 'Phòng đã được nhả cho khách khác. Vui lòng chọn lại để giữ phòng.' : message || 'Chọn phòng và ngày ở để bắt đầu đặt.'}
            </p>
            <Link href="/phong" className="btn-primary mt-5 inline-flex">Tìm phòng</Link>
          </div>
        )}
        {status === 'ready' && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_384px]">
            <div className="min-w-0">
              <h1 className="font-display text-3xl text-moss-900 lg:text-[2.5rem]">{title}</h1>
              <p aria-live="polite" className="mt-2 text-sm font-semibold text-error">
                {phase === 'warning' ? 'Sắp hết thời gian giữ phòng, hãy hoàn tất trong ít phút nữa.' : ''}
              </p>
              {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
              {children}
            </div>
            <aside aria-label="Tóm tắt đơn" className="lg:sticky lg:top-24 lg:self-start">{aside}</aside>
          </div>
        )}
      </div>
    </>
  );
}
