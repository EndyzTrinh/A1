import Link from 'next/link';
import SearchBar from '../SearchBar';
import { apiGet, formatVnd } from '@/lib/api';
import RoomImage from '@/components/RoomImage';
import FavoriteButton from '@/components/FavoriteButton';
import FilterPanel from './FilterPanel';

export const metadata = { title: 'Phòng nghỉ – Mộc Lam Boutique Hotel' };

const STAY_KEYS = ['checkin', 'checkout', 'adults', 'children'];
const FILTER_KEYS = ['view', 'balcony', 'bathtub', 'bed', 'amenities', 'minPrice', 'maxPrice', 'sort'];
const BED_LABEL = { king: 'Giường King', queen: 'Giường Queen', twin: '2 giường đơn' };

function pick(sp, keys) {
  const out = {};
  for (const k of keys) {
    const v = sp[k];
    if (v !== undefined && v !== '') out[k] = Array.isArray(v) ? v.join(',') : v;
  }
  return out;
}

function Filters({ options, current, stay }) {
  const has = (key, code) => (current[key] || '').split(',').includes(code);
  return (
    // key theo bộ lọc hiện tại: bấm "Xóa lọc" (đổi URL, cùng trang) thì form dựng lại, các ô tick được bỏ
    <form key={JSON.stringify(current)} action="/phong" className="space-y-5 rounded-lg border border-line bg-ivory p-4 text-sm">
      {Object.entries(stay).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <fieldset>
        <legend className="mb-2 font-semibold">Hướng nhìn</legend>
        {options.views.map((v) => (
          <label key={v.code} className="flex min-h-9 items-center gap-2">
            <input type="checkbox" name="view" value={v.code} defaultChecked={has('view', v.code)} /> {v.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Không gian</legend>
        <label className="flex min-h-9 items-center gap-2">
          <input type="checkbox" name="balcony" value="true" defaultChecked={current.balcony === 'true'} /> Có ban công
        </label>
        <select name="bathtub" defaultValue={current.bathtub || ''} className="field mt-2 !min-h-11 text-sm">
          <option value="">Bồn tắm: tất cả</option>
          <option value="true">Có bồn tắm</option>
          {options.bathtubs.map((b) => <option key={b.code} value={b.code}>{b.label}</option>)}
        </select>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Loại giường</legend>
        {options.beds.map((b) => (
          <label key={b.code} className="flex min-h-9 items-center gap-2">
            <input type="checkbox" name="bed" value={b.code} defaultChecked={has('bed', b.code)} /> {b.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Giá mỗi đêm (VNĐ)</legend>
        <div className="flex gap-2">
          <input name="minPrice" type="number" step="100000" placeholder="Từ" defaultValue={current.minPrice} className="field !mt-0 !min-h-11 w-1/2 text-sm" />
          <input name="maxPrice" type="number" step="100000" placeholder="Đến" defaultValue={current.maxPrice} className="field !mt-0 !min-h-11 w-1/2 text-sm" />
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Tiện nghi</legend>
        <div className="grid grid-cols-1 gap-1">
          {options.amenities.map((a) => (
            <label key={a.code} className="flex min-h-9 items-center gap-2">
              <input type="checkbox" name="amenities" value={a.code} defaultChecked={has('amenities', a.code)} /> {a.name}
            </label>
          ))}
        </div>
      </fieldset>
      <select name="sort" defaultValue={current.sort || 'price_asc'} className="field !min-h-11 text-sm">
        {options.sorts.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
      </select>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary !min-h-11 flex-1 !px-4">Áp dụng</button>
        <Link href={`/phong?${new URLSearchParams(stay)}`} className="btn-secondary !min-h-11 !px-4">Xóa lọc</Link>
      </div>
    </form>
  );
}

function RoomCard({ room, stay }) {
  const a = room.availability;
  const href = `/phong/${room.slug}${Object.keys(stay).length ? `?${new URLSearchParams(stay)}` : ''}`;
  return (
    <article className={`lift grid overflow-hidden rounded-lg border border-line bg-ivory md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] ${a?.soldOut ? 'opacity-60' : ''}`}>
      <Link href={href} className="block aspect-[4/3] overflow-hidden md:aspect-auto md:min-h-[260px]" tabIndex={-1} aria-hidden>
        <RoomImage src={room.coverImage} alt="" />
      </Link>
      <div className="flex flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-moss-900 md:text-[28px]"><Link href={href}>{room.name}</Link></h2>
          <FavoriteButton roomTypeId={room.id} roomName={room.name} />
        </div>
        <ul className="mt-2 flex flex-wrap gap-2 text-xs text-ink-2">
          {[`${room.areaM2} m²`, `${room.capacity.adults} người lớn${room.capacity.children ? ` + ${room.capacity.children} trẻ em` : ''}`, BED_LABEL[room.bedType],
            room.hasBalcony && 'Ban công', room.bathtub && `Bồn tắm${room.bathtub === 'lo-thien' ? ' lộ thiên' : ''}`].filter(Boolean)
            .map((c) => <li key={c} className="rounded-full bg-cream px-3 py-1">{c}</li>)}
        </ul>
        <p className="mt-3 line-clamp-2 text-sm text-ink-2">{room.shortDescription}</p>
        <p className="mt-2 text-xs text-ink-2">{room.amenities.slice(0, 4).map((x) => x.name).join(' · ')}</p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-xl font-semibold text-brass-800">
              {a ? formatVnd(a.averagePerNight) : `Từ ${formatVnd(room.priceFrom)}`}<span className="text-sm font-normal text-ink-2">/đêm</span>
            </p>
            <p className="text-xs text-ink-2">
              {a ? `Tổng ${a.nights} đêm: ${formatVnd(a.total)} · chưa gồm phí dịch vụ 5% và VAT 10%` : 'Chưa gồm phí dịch vụ 5% và VAT 10%'}
            </p>
            {a && (a.soldOut
              ? <p className="mt-1 text-xs font-semibold text-error">Hết phòng ngày này</p>
              : a.availableRooms <= 3 && <p className="mt-1 text-xs font-semibold text-terracotta">Chỉ còn {a.availableRooms} phòng</p>)}
          </div>
          <Link href={href} className="btn-secondary !min-h-11 !px-5">Xem chi tiết</Link>
        </div>
      </div>
    </article>
  );
}

// P03 – Phòng nghỉ / Kết quả tìm phòng (dùng API MB01-85 + MB01-88)
export default async function RoomsPage({ searchParams }) {
  const sp = await searchParams;
  const stay = pick(sp, STAY_KEYS);
  const current = pick(sp, FILTER_KEYS);
  const [result, opts] = await Promise.all([
    apiGet('/api/room-types', { ...stay, ...current, includeSoldOut: 'true', pageSize: '50' }),
    apiGet('/api/room-types/filters'),
  ]);
  const meta = result.body.meta;
  const suggestions = meta?.suggestions;

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-8 md:px-6 md:py-12">
      <p className="eyebrow">Mộc Lam · Phòng nghỉ</p>
      <h1 className="mt-2 font-display text-[36px] font-semibold text-moss-900 md:text-[48px]">Phòng nghỉ</h1>
      <div className="mt-6"><SearchBar values={stay} /></div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          {opts.ok && (
            <FilterPanel count={Object.keys(current).filter((k) => k !== 'sort').length}>
              <Filters options={opts.body.data} current={current} stay={stay} />
            </FilterPanel>
          )}
        </aside>
        <section className="space-y-4">
          {!result.ok && (
            <p className="rounded bg-error/10 p-4 text-error">{result.body.error?.message}</p>
          )}
          {result.ok && (
            <p className="text-sm">
              {meta.stay
                ? `Tìm thấy ${meta.availableRoomTypes}/${meta.matchedRoomTypes} hạng phòng còn trống cho ${meta.stay.nights} đêm`
                : `${meta.total} hạng phòng`}
            </p>
          )}
          {suggestions?.type === 'alternative_dates' && (
            <div className="rounded-lg border border-line bg-ivory p-4 text-sm">
              <p className="font-semibold text-error">{suggestions.message}</p>
              {suggestions.dates.length > 0 && <p className="mt-2">Ngày gần nhất còn phòng:</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.dates.map((d) => (
                  <Link key={d.checkIn} className="inline-flex min-h-11 items-center rounded border border-line px-3 hover:border-moss-900"
                    href={`/phong?${new URLSearchParams({ ...stay, ...current, checkin: d.checkIn, checkout: d.checkOut })}`}>
                    {d.checkIn} → {d.checkOut}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {suggestions?.type === 'multi_room' && (
            <p className="rounded-lg border border-line bg-ivory p-4 text-sm">{suggestions.message}</p>
          )}
          {result.ok && result.body.data.map((room) => <RoomCard key={room.id} room={room} stay={stay} />)}
          {result.ok && result.body.data.length === 0 && !suggestions && (
            <p className="rounded-lg border border-line bg-ivory p-6 text-center">Không còn phòng phù hợp. Hãy xóa bớt bộ lọc hoặc đổi ngày.</p>
          )}
        </section>
      </div>
    </div>
  );
}
