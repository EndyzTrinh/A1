import { formatVnd } from '@/lib/api';
import { formatStayDate } from '@/lib/stayDates.mjs';

const Line = ({ label, value }) => (
  <div className="flex justify-between gap-4"><dt className="text-ink-2">{label}</dt><dd>{value}</dd></div>
);

/** Tóm tắt đơn: mọi số tiền lấy từ API, trình duyệt không tự tính. */
export default function CartSummary({ cart }) {
  const { pricing } = cart;
  return (
    <>
      <h2 className="font-display text-2xl text-moss-900">Tóm tắt đơn</h2>
      <div className="mt-3 rounded-lg border border-line bg-ivory p-5">
        <p className="text-sm text-ink-2">{formatStayDate(cart.checkIn)} – {formatStayDate(cart.checkOut)} · {cart.nights} đêm</p>
        <ul className="mt-2 space-y-1 text-sm">
          {cart.rooms.map((r) => (
            <li key={r.detailId}>
              <span className="font-semibold text-moss-900">{r.roomType.name}</span> · {r.ratePlan.name}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
          <Line label={`Phòng · ${cart.nights} đêm`} value={formatVnd(pricing.roomSubtotal)} />
          {cart.addons.map((a) => (
            <Line key={a.code} label={`${a.name} × ${a.quantity}`} value={a.priceOnRequest ? 'Chờ xác nhận' : formatVnd(a.total)} />
          ))}
          {pricing.discount > 0 && <Line label="Ưu đãi" value={`−${formatVnd(pricing.discount)}`} />}
          <Line label={`Phí dịch vụ ${pricing.serviceFeePct}%`} value={formatVnd(pricing.serviceFee)} />
          <Line label={`VAT ${pricing.vatPct}%`} value={formatVnd(pricing.vat)} />
          <div className="flex items-baseline justify-between gap-4 pt-2">
            <dt className="font-semibold text-moss-900">Tổng cộng</dt>
            <dd className="font-display text-2xl text-moss-900">{formatVnd(pricing.total)}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
