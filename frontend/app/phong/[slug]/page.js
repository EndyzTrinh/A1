import Link from 'next/link';
import { notFound } from 'next/navigation';
import BookNowButton from '@/components/BookNowButton';
import SearchBar from '../../SearchBar';
import Icon from '@/components/Icon';
import RoomImage from '@/components/RoomImage';
import FavoriteButton from '@/components/FavoriteButton';
import { apiGet, apiPost, formatVnd } from '@/lib/api';
import { calendarRanges, planTags, soldOutDates } from '@/lib/ratePlans.mjs';
import { todayInHotel } from '@/lib/stayDates.mjs';

// P04 – Chi tiết hạng phòng (MB01-38), dùng API GET /api/room-types/:slug (MB01-85).

const STAY_KEYS = ['checkin', 'checkout', 'adults', 'children'];
const BED_LABEL = { king: 'Giường King', queen: 'Giường Queen', twin: '2 giường đơn' };
const VIEW_LABEL = { pho: 'Hướng phố', song: 'Hướng sông', 'noi-khu': 'Hướng nội khu', 'san-thuong': 'Hướng sân thượng' };
const POLICIES = [
  ['Nhận / trả phòng', 'Nhận phòng từ 14:00, trả phòng trước 12:00.'],
  ['Hủy phòng', 'Gói Linh hoạt và Kèm ăn sáng: hủy miễn phí trước 14:00 ngày nhận phòng ít nhất 48 giờ; hủy muộn hơn thu tiền đêm đầu. Gói Không hoàn hủy: không hoàn tiền.'],
  ['Trẻ em', 'Dưới 6 tuổi miễn phí khi dùng giường có sẵn; 6 – 11 tuổi phụ thu ăn sáng 90.000 đ/ngày; từ 12 tuổi tính như người lớn.'],
  ['Giường phụ', '500.000 đ/đêm gồm ăn sáng, tối đa 1 giường, chỉ phòng từ 46 m².'],
  ['Thú cưng, hút thuốc', 'Không nhận thú cưng. Không hút thuốc trong phòng (phí vệ sinh 1.000.000 đ).'],
  ['Thuế & phí', 'Giá hiển thị chưa gồm VAT 10% và phí dịch vụ 5%.'],
];

const formatDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const res = await apiGet(`/api/room-types/${encodeURIComponent(slug)}`);
  return { title: res.ok ? `${res.body.data.name} – Mộc Lam Boutique Hotel` : 'Phòng nghỉ – Mộc Lam Boutique Hotel' };
}

/** Gói giá của hạng phòng. Có ngày ở thì kèm giá mỗi đêm và tổng, lấy từ API báo giá. */
function RatePlans({ plans, quotes }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-[28px] font-semibold text-moss-900">Gói giá</h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {plans.map((plan) => {
          const quote = quotes?.[plan.code];
          return (
            <li key={plan.code} className="flex flex-col rounded-lg border border-line bg-ivory p-4">
              <h3 className="font-semibold text-moss-900">{plan.name}</h3>
              <p className="mt-1 text-sm text-ink-2">{plan.description}</p>
              <ul className="mt-3 flex flex-wrap gap-2 text-xs text-ink-2">
                {planTags(plan).map((t) => <li key={t} className="rounded-full bg-cream px-3 py-1">{t}</li>)}
              </ul>
              <p className="mt-auto pt-4 text-lg font-semibold text-brass-800">
                {quote ? <>{formatVnd(quote.pricePerNight)}<span className="text-sm font-normal text-ink-2">/đêm</span></> : <span className="text-sm font-normal text-ink-2">Chọn ngày để xem giá</span>}
              </p>
              {quote && <p className="text-xs text-ink-2">Tổng {quote.nights} đêm: {formatVnd(quote.subtotal)}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PriceWidget({ room, stay, soldOut }) {
  const a = room.availability;
  return (
    <div className="rounded-lg border border-line bg-ivory p-5 shadow-[var(--shadow-2)]">
      <p className="text-2xl font-semibold text-brass-800">
        {formatVnd(a ? a.averagePerNight : room.priceFrom)}<span className="text-sm font-normal text-ink-2">/đêm</span>
      </p>
      {!a && <p className="mt-1 text-sm text-ink-2">Chọn ngày để xem giá và phòng trống.</p>}
      {a && (
        <>
          <ul className="mt-4 space-y-1 text-sm text-ink-2">
            {a.nightly.map((n) => (
              <li key={n.date} className="flex justify-between">
                <span>{formatDate(n.date)}{n.isWeekend ? ' · cuối tuần' : ''}</span><span>{formatVnd(n.price)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-line pt-3 font-semibold text-moss-900">
            <span>Tổng {a.nights} đêm</span><span>{formatVnd(a.total)}</span>
          </p>
          <p className="text-xs text-ink-2">Chưa gồm VAT 10% và phí dịch vụ 5%.</p>
          {!room.fitsGuests && <p role="alert" className="mt-3 text-sm text-error">Số khách vượt sức chứa của hạng phòng này.</p>}
          {a.soldOut
            ? <p role="alert" className="mt-3 text-sm font-semibold text-error">Hết phòng cho ngày đã chọn.</p>
            : <p className="mt-3 text-sm text-success">Còn {a.availableRooms} phòng trống.</p>}
        </>
      )}
      <BookNowButton
        roomTypeSlug={room.slug}
        stay={stay}
        ready={Boolean(a && room.fitsGuests && !a.soldOut)}
      />
      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-2 text-sm font-semibold text-moss-900">{a ? 'Đổi ngày' : 'Chọn ngày'}</p>
        <SearchBar key={`${stay.checkin}-${stay.checkout}`} variant="panel" action="" values={stay} soldOutDates={soldOut} />
      </div>
    </div>
  );
}

export default async function RoomDetailPage({ params, searchParams }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const stay = Object.fromEntries(STAY_KEYS.filter((k) => sp[k]).map((k) => [k, String(sp[k])]));
  const res = await apiGet(`/api/room-types/${encodeURIComponent(slug)}`, stay);
  if (res.status === 404) notFound();

  if (!res.ok) {
    return (
      <div className="mx-auto max-w-[1200px] px-5 py-12 md:px-6">
        <p role="alert" className="rounded bg-error/10 p-4 text-error">{res.body.error?.message || 'Không tải được hạng phòng'}</p>
        <div className="mt-6"><SearchBar values={stay} /></div>
      </div>
    );
  }

  const room = res.body.data;
  const today = todayInHotel();
  const sellable = room.availability && !room.availability.soldOut && room.fitsGuests;
  const [plansRes, calendars] = await Promise.all([
    apiGet('/api/rate-plans', { roomType: slug }),
    Promise.all(calendarRanges(today, 365).map(({ from, to }) => apiGet(`/api/room-types/${encodeURIComponent(slug)}/calendar`, { from, to }))),
  ]);
  const plans = plansRes.ok ? plansRes.body.data : [];
  const soldOut = soldOutDates(calendars.filter((c) => c.ok).map((c) => c.body.data));
  const quoteResults = sellable
    ? await Promise.all(plans.map((plan) => apiPost('/api/pricing/quote', {
        checkIn: stay.checkin,
        checkOut: stay.checkout,
        rooms: [{ roomTypeSlug: slug, ratePlan: plan.code, adults: Number(stay.adults || 2), children: Number(stay.children || 0) }],
      })))
    : [];
  const quotes = Object.fromEntries(plans.flatMap((plan, i) => (quoteResults[i]?.ok ? [[plan.code, quoteResults[i].body.data.rooms[0]]] : [])));
  const images = room.images.length ? room.images : [null];
  const back = `/phong${Object.keys(stay).length ? `?${new URLSearchParams(stay)}` : ''}`;
  const facts = [
    `${room.areaM2} m²`,
    `${room.capacity.adults} người lớn${room.capacity.children ? ` + ${room.capacity.children} trẻ em` : ''}`,
    BED_LABEL[room.bedType],
    VIEW_LABEL[room.view] || room.view,
    room.hasBalcony && 'Ban công',
    room.bathtub && `Bồn tắm${room.bathtub === 'lo-thien' ? ' lộ thiên' : ''}`,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-6 md:px-6 md:py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="hover:text-moss-900">Trang chủ</Link></li>
          <li aria-hidden><Icon name="caretRight" size={12} /></li>
          <li><Link href={back} className="hover:text-moss-900">Phòng nghỉ</Link></li>
          <li aria-hidden><Icon name="caretRight" size={12} /></li>
          <li aria-current="page" className="text-moss-900">{room.name}</li>
        </ol>
      </nav>

      <div className="mt-4 flex items-start justify-between gap-4">
        <h1 className="font-display text-[36px] font-semibold leading-tight text-moss-900 md:text-[48px]">{room.name}</h1>
        <FavoriteButton roomTypeId={room.id} roomName={room.name} className="mt-2" />
      </div>
      {room.nameEn && <p className="text-ink-2">{room.nameEn}</p>}

      {/* Gallery: 1 ảnh lớn + 2 ảnh nhỏ (desktop), vuốt ngang (mobile) */}
      <div className="-mx-5 mt-6 flex snap-x snap-mandatory gap-2 overflow-x-auto md:mx-0 md:grid md:grid-cols-3 md:grid-rows-2 md:overflow-hidden md:rounded-lg">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`aspect-[4/3] w-full shrink-0 snap-center md:w-auto ${i === 0 ? 'md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-[440px]' : ''}`}>
            <RoomImage src={images[i % images.length]} alt={i === 0 ? room.name : ''} priority={i === 0} />
          </div>
        ))}
      </div>
      {room.images.length <= 1 && <p className="mt-2 text-xs text-ink-2">Ảnh minh họa, ảnh thật của hạng phòng đang được cập nhật.</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <ul className="flex flex-wrap gap-2 text-sm text-ink-2">
            {facts.map((f) => <li key={f} className="rounded-full bg-cream px-3 py-1">{f}</li>)}
          </ul>
          <section className="mt-8">
            <h2 className="font-display text-[28px] font-semibold text-moss-900">Tổng quan</h2>
            <p className="mt-3 leading-relaxed text-ink-2">{room.description || room.shortDescription}</p>
          </section>
          <section className="mt-8">
            <h2 className="font-display text-[28px] font-semibold text-moss-900">Tiện nghi trong phòng</h2>
            <ul className="mt-4 grid gap-3 text-ink-2 sm:grid-cols-2">
              {room.amenities.map((x) => (
                <li key={x.code} className="flex items-center gap-3"><Icon name="check" className="text-brass-700" /> {x.name}</li>
              ))}
            </ul>
          </section>
          {plans.length > 0 && <RatePlans plans={plans} quotes={quotes} />}
          <section className="mt-8">
            <h2 className="font-display text-[28px] font-semibold text-moss-900">Chính sách</h2>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              {POLICIES.map(([k, v]) => (
                <div key={k} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
                  <dt className="font-semibold text-moss-900">{k}</dt><dd className="text-ink-2">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        <aside id="dat-phong" className="scroll-mt-24 lg:sticky lg:top-28 lg:self-start">
          <PriceWidget room={room} stay={stay} soldOut={soldOut} />
        </aside>
      </div>

      {/* Mobile: thanh giá cố định đáy màn hình (Figma P04 Mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-ivory px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-2)] lg:hidden">
        <p className="text-lg font-semibold text-brass-800">
          {formatVnd(room.availability ? room.availability.averagePerNight : room.priceFrom)}<span className="text-xs font-normal text-ink-2">/đêm</span>
        </p>
        <a href="#dat-phong" className="btn-primary !min-h-11 !px-5">{room.availability ? 'Xem giá & đặt' : 'Chọn ngày'}</a>
      </div>
    </div>
  );
}
