import Link from 'next/link';
import SearchBar from '../SearchBar';
import { apiGet, formatVnd } from '@/lib/api';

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
    <form action="/phong" className="space-y-5 rounded-lg bg-white p-4 text-sm shadow-sm">
      {Object.entries(stay).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <fieldset>
        <legend className="mb-2 font-semibold">Hướng nhìn</legend>
        {options.views.map((v) => (
          <label key={v.code} className="flex items-center gap-2">
            <input type="checkbox" name="view" value={v.code} defaultChecked={has('view', v.code)} /> {v.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Không gian</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="balcony" value="true" defaultChecked={current.balcony === 'true'} /> Có ban công
        </label>
        <select name="bathtub" defaultValue={current.bathtub || ''} className="mt-2 w-full rounded border px-2 py-1">
          <option value="">Bồn tắm: tất cả</option>
          <option value="true">Có bồn tắm</option>
          {options.bathtubs.map((b) => <option key={b.code} value={b.code}>{b.label}</option>)}
        </select>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Loại giường</legend>
        {options.beds.map((b) => (
          <label key={b.code} className="flex items-center gap-2">
            <input type="checkbox" name="bed" value={b.code} defaultChecked={has('bed', b.code)} /> {b.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Giá mỗi đêm (VNĐ)</legend>
        <div className="flex gap-2">
          <input name="minPrice" type="number" step="100000" placeholder="Từ" defaultValue={current.minPrice} className="w-1/2 rounded border px-2 py-1" />
          <input name="maxPrice" type="number" step="100000" placeholder="Đến" defaultValue={current.maxPrice} className="w-1/2 rounded border px-2 py-1" />
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Tiện nghi</legend>
        <div className="grid grid-cols-1 gap-1">
          {options.amenities.map((a) => (
            <label key={a.code} className="flex items-center gap-2">
              <input type="checkbox" name="amenities" value={a.code} defaultChecked={has('amenities', a.code)} /> {a.name}
            </label>
          ))}
        </div>
      </fieldset>
      <select name="sort" defaultValue={current.sort || 'price_asc'} className="w-full rounded border px-2 py-1">
        {options.sorts.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
      </select>
      <div className="flex gap-2">
        <button type="submit" className="flex-1 rounded bg-moss-900 px-3 py-2 text-cream">Áp dụng</button>
        <Link href={`/phong?${new URLSearchParams(stay)}`} className="rounded border px-3 py-2">Xóa lọc</Link>
      </div>
    </form>
  );
}

function RoomCard({ room }) {
  const a = room.availability;
  return (
    <article className={`grid gap-4 rounded-lg bg-white p-4 shadow-sm md:grid-cols-[220px_1fr] ${a?.soldOut ? 'opacity-60' : ''}`}>
      <div className="flex aspect-[4/3] items-center justify-center rounded bg-moss-900/10 font-display text-lg text-moss-900/60">
        {room.name}
      </div>
      <div>
        <h2 className="font-display text-2xl">{room.name}</h2>
        <p className="mt-1 text-xs text-moss-900/70">
          {room.areaM2} m² · {room.capacity.adults} người lớn{room.capacity.children ? ` + ${room.capacity.children} trẻ em` : ''} · {BED_LABEL[room.bedType]}
          {room.hasBalcony ? ' · Ban công' : ''}{room.bathtub ? ` · Bồn tắm${room.bathtub === 'lo-thien' ? ' lộ thiên' : ''}` : ''}
        </p>
        <p className="mt-2 text-sm">{room.shortDescription}</p>
        <p className="mt-2 text-xs text-moss-900/60">{room.amenities.slice(0, 4).map((x) => x.name).join(' · ')}</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-lg font-semibold text-brass-700">
              {a ? formatVnd(a.averagePerNight) : `Từ ${formatVnd(room.priceFrom)}`}<span className="text-sm font-normal">/đêm</span>
            </p>
            {a && <p className="text-xs">Tổng {a.nights} đêm: {formatVnd(a.total)}</p>}
          </div>
          {a && (a.soldOut
            ? <span className="rounded bg-red-100 px-2 py-1 text-xs text-red-700">Hết phòng ngày này</span>
            : <span className="rounded bg-brass-500/20 px-2 py-1 text-xs">Còn {a.availableRooms} phòng</span>)}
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
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-4xl">Phòng nghỉ</h1>
      <div className="mt-6"><SearchBar values={stay} /></div>

      <div className="mt-8 grid gap-6 md:grid-cols-[260px_1fr]">
        <aside>{opts.ok && <Filters options={opts.body.data} current={current} stay={stay} />}</aside>
        <section className="space-y-4">
          {!result.ok && (
            <p className="rounded bg-red-50 p-4 text-red-700">{result.body.error?.message}</p>
          )}
          {result.ok && (
            <p className="text-sm">
              {meta.stay
                ? `Tìm thấy ${meta.availableRoomTypes}/${meta.matchedRoomTypes} hạng phòng còn trống cho ${meta.stay.nights} đêm`
                : `${meta.total} hạng phòng`}
            </p>
          )}
          {suggestions?.type === 'alternative_dates' && (
            <div className="rounded bg-white p-4 text-sm shadow-sm">
              <p className="font-semibold text-red-700">{suggestions.message}</p>
              {suggestions.dates.length > 0 && <p className="mt-2">Ngày gần nhất còn phòng:</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.dates.map((d) => (
                  <Link key={d.checkIn} className="rounded border px-2 py-1"
                    href={`/phong?${new URLSearchParams({ ...stay, ...current, checkin: d.checkIn, checkout: d.checkOut })}`}>
                    {d.checkIn} → {d.checkOut}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {suggestions?.type === 'multi_room' && (
            <p className="rounded bg-white p-4 text-sm shadow-sm">{suggestions.message}</p>
          )}
          {result.ok && result.body.data.map((room) => <RoomCard key={room.id} room={room} />)}
          {result.ok && result.body.data.length === 0 && !suggestions && (
            <p className="rounded bg-white p-6 text-center">Không còn phòng phù hợp. Hãy xóa bớt bộ lọc hoặc đổi ngày.</p>
          )}
        </section>
      </div>
    </div>
  );
}
