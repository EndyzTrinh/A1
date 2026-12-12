'use client';

// P09 – Đặt phòng bước 1: gói giá và dịch vụ thêm (MB01-41).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import BookingShell from '@/components/BookingShell';
import CartSummary from '@/components/CartSummary';
import useCart from '@/components/useCart';
import { api } from '@/lib/clientApi';
import { setAdding } from '@/lib/bookingCart';
import { formatVnd } from '@/lib/api';
import { addonLimit, addonPriceText, addonQuantities, toAddonItems } from '@/lib/cart.mjs';

const planNote = (p) =>
  [p.includesBreakfast && 'Gồm ăn sáng', p.refundable ? `Hủy miễn phí trước ${p.freeCancelHours} giờ` : 'Thanh toán ngay · Không hoàn tiền']
    .filter(Boolean)
    .join(' · ');

/** Các gói giá của một phòng trong giỏ, kèm giá mỗi đêm của từng gói (API báo giá). */
function RatePlans({ cart, room, index, hold }) {
  const [plans, setPlans] = useState([]);
  const [prices, setPrices] = useState({});
  const { slug } = room.roomType;
  const { checkIn, checkOut } = cart;
  const { adults, children } = room;

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = (await api('/api/rate-plans', { params: { roomType: slug } })).data || [];
      const quoted = await Promise.all(list.map(async (p) => {
        const res = await api('/api/pricing/quote', {
          method: 'POST',
          body: { checkIn, checkOut, rooms: [{ roomTypeSlug: slug, ratePlan: p.code, adults, children }] },
        });
        return [p.code, res.data?.rooms[0].pricePerNight];
      }));
      if (!alive) return;
      setPlans(list);
      setPrices(Object.fromEntries(quoted));
    })();
    return () => { alive = false; };
  }, [slug, checkIn, checkOut, adults, children]);

  return (
    <section className="mt-6 rounded-lg border border-line bg-ivory p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-moss-900">{room.roomType.name}</h2>
          <p className="text-sm text-ink-2">{adults} người lớn{children ? `, ${children} trẻ em` : ''}</p>
        </div>
        {cart.rooms.length > 1 && (
          <button type="button" className="btn-ghost" disabled={hold.busy}
            onClick={() => hold.change(`/rooms/${room.detailId}`, { method: 'DELETE' })}>
            Bỏ phòng này
          </button>
        )}
      </div>
      <fieldset className="mt-3 space-y-3" disabled={hold.busy}>
        <legend className="sr-only">Gói giá cho phòng {index + 1}: {room.roomType.name}</legend>
        {plans.map((p) => {
          const selected = room.ratePlan.code === p.code;
          return (
            <label key={p.code}
              className={`flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border p-4 ${selected ? 'border-moss-900 bg-cream' : 'border-line'}`}>
              <input type="radio" name={`plan-${room.detailId}`} checked={selected} className="accent-moss-900"
                onChange={() => hold.change(`/rooms/${room.detailId}`, { method: 'PATCH', body: { ratePlan: p.code } })} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-moss-900">{p.name}</span>
                <span className="block text-sm text-ink-2">{planNote(p)}</span>
              </span>
              <span className="font-display text-xl text-moss-900">
                {prices[p.code] !== undefined ? `${formatVnd(prices[p.code])} / đêm` : '…'}
              </span>
            </label>
          );
        })}
      </fieldset>
    </section>
  );
}

function Addons({ cart, hold }) {
  const [addons, setAddons] = useState([]);
  useEffect(() => {
    let alive = true;
    api('/api/addons').then((res) => { if (alive) setAddons(res.data || []); });
    return () => { alive = false; };
  }, []);

  const quantities = addonQuantities(cart.addons);
  const set = (code, quantity) =>
    hold.change('/addons', { method: 'PUT', body: { items: toAddonItems({ ...quantities, [code]: quantity }) } });

  return (
    <section className="mt-8">
      <h2 className="font-display text-2xl text-moss-900">Dịch vụ thêm</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {addons.map((a) => {
          const quantity = quantities[a.code] || 0;
          return (
            <li key={a.code} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-ivory p-4">
              <div className="min-w-0">
                <p className="font-semibold text-moss-900">{a.name}</p>
                <p className="text-sm text-ink-2">{addonPriceText(a)}</p>
                {a.requiresConfirmation && <span className="mt-1 inline-block rounded bg-warning px-2 text-xs text-moss-900">Cần xác nhận</span>}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary !px-4" aria-label={`Bớt ${a.name}`}
                  disabled={hold.busy || quantity === 0} onClick={() => set(a.code, quantity - 1)}>−</button>
                <output className="w-6 text-center font-semibold" aria-label={`Số lượng ${a.name}`}>{quantity}</output>
                <button type="button" className="btn-secondary !px-4" aria-label={`Thêm ${a.name}`}
                  disabled={hold.busy || quantity >= addonLimit(a, cart.rooms.length)} onClick={() => set(a.code, quantity + 1)}>+</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function ChooseRatePage() {
  const hold = useCart();
  const { cart } = hold;
  const ready = hold.status === 'ready';
  const stay = ready ? `checkin=${cart.checkIn}&checkout=${cart.checkOut}` : '';
  return (
    <BookingShell step={0} title="Chọn gói giá & dịch vụ thêm" hold={hold} aside={ready && <CartSummary cart={cart} />}>
      {ready && (
        <>
          {cart.rooms.map((room, i) => <RatePlans key={room.detailId} cart={cart} room={room} index={i} hold={hold} />)}
          {cart.rooms.length < cart.maxRooms && (
            <Link href={`/phong?${stay}`} onClick={() => setAdding(true)} className="btn-ghost mt-3 inline-flex">+ Thêm phòng</Link>
          )}
          <Addons cart={cart} hold={hold} />
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <button type="button" className="btn-ghost" disabled={hold.busy} onClick={() => hold.change('', { method: 'DELETE' })}>
              Hủy giỏ và nhả phòng
            </button>
            <Link href="/dat-phong/thong-tin" className="btn-primary">Tiếp tục</Link>
          </div>
        </>
      )}
    </BookingShell>
  );
}
