'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from '@/lib/clientApi';
import AdminTokenBox from '@/components/AdminTokenBox';

const TABS = ['Bảng giá theo tháng', 'Mùa và lịch mùa', 'Gói giá', 'Dịch vụ thêm'];
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n);
const UNIT_LABEL = { per_booking: '/ đơn', per_person_night: '/ người / đêm', per_unit: '/ lượt' };
const SCOPE_LABEL = { per_booking: 'đơn', per_room: 'phòng' };
const errorText = (res) => res.error?.message || 'Có lỗi xảy ra, vui lòng thử lại';

function Notice({ msg }) {
  if (!msg) return null;
  return <p role={msg.type === 'error' ? 'alert' : 'status'} className={`mt-3 rounded px-3 py-2 text-sm ${msg.type === 'error' ? 'bg-red-50 text-error' : 'bg-green-50 text-success'}`}>{msg.text}</p>;
}

// ---------- Tab 1: lưới hạng × tháng (như Figma A07) ----------
function RateGrid() {
  const [year, setYear] = useState(new Date().getFullYear() < 2027 ? 2027 : new Date().getFullYear());
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [weekend, setWeekend] = useState(false);

  useEffect(() => {
    api('/api/admin/rates', { params: { year } }).then((res) => (res.ok ? setData(res.data) : setErr(errorText(res))));
  }, [year]);

  if (err) return <Notice msg={{ type: 'error', text: err }} />;
  if (!data) return <p className="mt-4 text-sm">Đang tải…</p>;
  const season = Object.fromEntries(data.seasons.map((s) => [s.code, s]));
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">Năm
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded border px-2 py-1">
            {[2026, 2027, 2028].map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={weekend} onChange={(e) => setWeekend(e.target.checked)} /> Xem giá cuối tuần (T6, T7)</label>
        <span className="flex flex-wrap gap-3">
          {data.seasons.map((s) => (
            <span key={s.code} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded" style={{ background: s.color }} />{s.name} {s.adjustPct > 0 ? `+${s.adjustPct}` : s.adjustPct}%</span>
          ))}
        </span>
      </div>
      <div className="mt-3 overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full min-w-[1100px] text-xs">
          <thead className="bg-moss-900 text-left text-cream">
            <tr>
              <th className="sticky left-0 bg-moss-900 px-3 py-2">Hạng phòng</th>
              <th className="px-2 py-2 text-right">Giá cơ bản</th>
              {data.months.map((m) => (
                <th key={m.month} className="px-2 py-2 text-right" title={Object.entries(m.seasonDays).map(([c, d]) => `${season[c]?.name}: ${d} ngày`).join(', ') + (m.uncovered ? ` · chưa có lịch: ${m.uncovered} ngày` : '')}>
                  T{m.month}{m.mixed ? '*' : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.roomTypes.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="sticky left-0 min-w-[190px] bg-white px-3 py-2 font-medium">{t.name}</td>
                <td className="px-2 py-2 text-right">{vnd(t.basePrice)}</td>
                {t.months.map((m) => (
                  <td key={m.month} className="px-2 py-2 text-right" style={{ background: m.season ? `${season[m.season].color}33` : undefined }}>
                    {vnd(weekend ? m.weekend : m.weekday)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-moss-900/70">
        Mỗi tháng tô màu theo mùa chiếm nhiều ngày nhất. Dấu * là tháng có nhiều mùa (rê chuột vào tiêu đề tháng để xem số ngày). Ngày chưa có lịch mùa tính theo giá cơ bản.
      </p>
    </div>
  );
}

// ---------- Tab 2: % mùa và lịch mùa (BR30) ----------
function Seasons() {
  const [data, setData] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const res = await api('/api/admin/seasons');
    if (!res.ok) return setMsg({ type: 'error', text: errorText(res) });
    setData(res.data);
    return setPeriods(res.data.periods.map(({ id, ...p }) => ({ ...p, note: p.note || '' })));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function saveSeason(s, form) {
    const res = await api(`/api/admin/seasons/${s.id}`, { method: 'PATCH', body: { name: form.name, adjustPct: Number(form.adjustPct), color: form.color } });
    setMsg(res.ok ? { type: 'ok', text: `Đã lưu mùa ${res.data.name}` } : { type: 'error', text: errorText(res) });
    if (res.ok) load();
  }

  async function savePeriods() {
    const res = await api('/api/admin/season-periods', { method: 'PUT', body: { periods } });
    if (!res.ok) return setMsg({ type: 'error', text: errorText(res) });
    setData(res.data);
    return setMsg({ type: 'ok', text: res.data.gaps.length ? `Đã lưu lịch mùa. Còn ${res.data.gaps.length} khoảng trống tính theo giá cơ bản.` : 'Đã lưu lịch mùa' });
  }

  const setP = (i, k) => (e) => setPeriods(periods.map((p, j) => (j === i ? { ...p, [k]: e.target.value } : p)));

  if (!data) return <Notice msg={msg} />;
  return (
    <div className="mt-4 space-y-6">
      <Notice msg={msg} />
      <section className="rounded-lg bg-white p-4 shadow-sm">
        <h2 className="font-semibold">Mùa giá</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {data.seasons.map((s) => <SeasonCard key={s.id} season={s} onSave={saveSeason} />)}
        </div>
      </section>
      <section className="rounded-lg bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Lịch mùa ({periods.length} khoảng ngày)</h2>
          <div className="flex gap-2 text-sm">
            <button type="button" className="rounded border px-3 py-1" onClick={() => setPeriods([...periods, { seasonCode: 'low', startDate: '', endDate: '', note: '' }])}>Thêm khoảng</button>
            <button type="button" className="rounded bg-moss-900 px-3 py-1 text-cream" onClick={savePeriods}>Lưu lịch mùa</button>
          </div>
        </div>
        {data.gaps.length > 0 && (
          <p className="mt-2 text-sm text-warning">Ngày chưa thuộc mùa nào: {data.gaps.map((g) => `${g.from} – ${g.to}`).join('; ')}</p>
        )}
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-moss-900/70"><tr><th className="py-1">Mùa</th><th>Từ ngày</th><th>Đến ngày (tính cả ngày)</th><th>Ghi chú</th><th /></tr></thead>
          <tbody>
            {periods.map((p, i) => (
              // eslint-disable-next-line react/no-array-index-key
              <tr key={i} className="border-t">
                <td className="py-1 pr-2">
                  <select aria-label="Mùa" value={p.seasonCode} onChange={setP(i, 'seasonCode')} className="rounded border px-2 py-1">
                    {data.seasons.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                </td>
                <td className="pr-2"><input aria-label="Từ ngày" type="date" value={p.startDate} onChange={setP(i, 'startDate')} className="rounded border px-2 py-1" /></td>
                <td className="pr-2"><input aria-label="Đến ngày" type="date" value={p.endDate} onChange={setP(i, 'endDate')} className="rounded border px-2 py-1" /></td>
                <td className="pr-2"><input aria-label="Ghi chú" value={p.note} onChange={setP(i, 'note')} maxLength={100} className="w-full rounded border px-2 py-1" /></td>
                <td><button type="button" className="text-error underline" onClick={() => setPeriods(periods.filter((_, j) => j !== i))}>Xóa</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-moss-900/70">Các khoảng không được chồng lên nhau. Bấm “Lưu lịch mùa” để thay toàn bộ lịch.</p>
      </section>
    </div>
  );
}

function SeasonCard({ season, onSave }) {
  const [form, setForm] = useState({ name: season.name, adjustPct: season.adjustPct, color: season.color });
  return (
    <form className="rounded border p-3 text-sm" onSubmit={(e) => { e.preventDefault(); onSave(season, form); }}>
      <label className="block">Tên mùa<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-2 py-1" /></label>
      <div className="mt-2 flex gap-2">
        <label className="flex-1">% so với giá cơ bản<input type="number" min={-50} max={200} step={1} value={form.adjustPct} onChange={(e) => setForm({ ...form, adjustPct: e.target.value })} className="mt-1 w-full rounded border px-2 py-1" /></label>
        <label>Màu<input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="mt-1 block h-8 w-12 rounded border" /></label>
      </div>
      <button type="submit" className="mt-3 rounded bg-moss-900 px-3 py-1 text-cream">Lưu</button>
    </form>
  );
}

// ---------- Tab 3: gói giá (BR12, BR15, BR18) ----------
function RatePlans() {
  const [plans, setPlans] = useState(null);
  const [types, setTypes] = useState([]);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([api('/api/admin/rate-plans'), api('/api/admin/rates')]);
    if (!p.ok) return setMsg({ type: 'error', text: errorText(p) });
    setPlans(p.data);
    return t.ok && setTypes(t.data.roomTypes.map(({ id, name }) => ({ id, name })));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(form) {
    const body = {
      name: form.name, description: form.description || null, adjustType: form.adjustType, adjustValue: Number(form.adjustValue),
      refundable: form.refundable, freeCancelHours: form.refundable ? Number(form.freeCancelHours) : null,
      includesBreakfast: form.includesBreakfast, allowPayAtHotel: form.allowPayAtHotel, isActive: form.isActive, roomTypeIds: form.roomTypeIds,
    };
    if (!form.id) body.code = form.code;
    const res = await api(form.id ? `/api/admin/rate-plans/${form.id}` : '/api/admin/rate-plans', { method: form.id ? 'PATCH' : 'POST', body });
    if (!res.ok) return setMsg({ type: 'error', text: errorText(res) });
    setEditing(null);
    setMsg({ type: 'ok', text: `Đã lưu gói ${res.data.name}` });
    return load();
  }

  if (!plans) return <Notice msg={msg} />;
  return (
    <div className="mt-4">
      <Notice msg={msg} />
      <div className="mt-3 overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-moss-900 text-left text-cream">
            <tr><th className="px-3 py-2">Gói</th><th>Điều chỉnh</th><th>Hủy miễn phí</th><th>Ăn sáng</th><th>Trả tại KS</th><th>Hạng áp dụng</th><th>Trạng thái</th><th /></tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="px-3 py-2"><span className="font-medium">{p.name}</span><br /><code className="text-xs text-moss-900/60">{p.code}</code></td>
                <td>{p.adjustType === 'percent' ? `${p.adjustValue}%` : `${p.adjustValue >= 0 ? '+' : ''}${vnd(p.adjustValue)} đ/đêm`}</td>
                <td>{p.refundable ? `Trước ${p.freeCancelHours} giờ` : 'Không hoàn hủy'}</td>
                <td>{p.includesBreakfast ? 'Có' : '—'}</td>
                <td>{p.allowPayAtHotel ? 'Có' : '—'}</td>
                <td>{p.roomTypeIds.length}/{types.length || '…'}</td>
                <td>{p.isActive ? 'Đang bán' : 'Tạm ẩn'}</td>
                <td className="pr-3 text-right"><button type="button" className="underline" onClick={() => setEditing({ ...p, description: p.description || '' })}>Sửa</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="mt-3 rounded border px-3 py-1 text-sm" onClick={() => setEditing({
        code: '', name: '', description: '', adjustType: 'percent', adjustValue: 0, refundable: true, freeCancelHours: 48,
        includesBreakfast: false, allowPayAtHotel: false, isActive: true, roomTypeIds: types.map((t) => t.id),
      })}>Thêm gói giá</button>
      {editing && <PlanForm plan={editing} types={types} onSave={save} onCancel={() => setEditing(null)} />}
    </div>
  );
}

function PlanForm({ plan, types, onSave, onCancel }) {
  const [f, setF] = useState(plan);
  const set = (k, cast = (x) => x) => (e) => setF({ ...f, [k]: cast(e.target.type === 'checkbox' ? e.target.checked : e.target.value) });
  const toggleType = (id) => setF({ ...f, roomTypeIds: f.roomTypeIds.includes(id) ? f.roomTypeIds.filter((x) => x !== id) : [...f.roomTypeIds, id] });
  return (
    <form className="mt-4 grid gap-3 rounded-lg bg-white p-4 text-sm shadow-sm md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
      <h2 className="font-semibold md:col-span-2">{f.id ? `Sửa gói ${plan.name}` : 'Thêm gói giá'}</h2>
      {!f.id && <label>Mã gói (chữ thường, số, _)<input required value={f.code} onChange={set('code')} pattern="[a-z][a-z0-9_]{2,29}" className="mt-1 w-full rounded border px-2 py-1" /></label>}
      <label>Tên gói<input required value={f.name} onChange={set('name')} className="mt-1 w-full rounded border px-2 py-1" /></label>
      <label className="md:col-span-2">Quyền lợi hiển thị<input value={f.description} onChange={set('description')} maxLength={500} className="mt-1 w-full rounded border px-2 py-1" /></label>
      <div className="flex gap-2">
        <label>Cách điều chỉnh
          <select value={f.adjustType} onChange={set('adjustType')} className="mt-1 block rounded border px-2 py-1">
            <option value="percent">% tiền phòng</option><option value="amount">Số tiền / đêm</option>
          </select>
        </label>
        <label className="flex-1">Giá trị<input type="number" required value={f.adjustValue} onChange={set('adjustValue')} className="mt-1 w-full rounded border px-2 py-1" /></label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.refundable} onChange={set('refundable')} /> Được hoàn hủy</label>
        {f.refundable && <label>Hủy miễn phí trước (giờ)<input type="number" min={0} max={720} required value={f.freeCancelHours ?? 48} onChange={set('freeCancelHours')} className="mt-1 block w-24 rounded border px-2 py-1" /></label>}
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.includesBreakfast} onChange={set('includesBreakfast')} /> Gồm ăn sáng</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.allowPayAtHotel} onChange={set('allowPayAtHotel')} /> Cho trả tại khách sạn</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.isActive} onChange={set('isActive')} /> Đang bán</label>
      </div>
      <fieldset className="md:col-span-2">
        <legend>Áp dụng cho hạng phòng</legend>
        <div className="mt-1 grid gap-1 sm:grid-cols-2">
          {types.map((t) => <label key={t.id} className="flex items-center gap-2"><input type="checkbox" checked={f.roomTypeIds.includes(t.id)} onChange={() => toggleType(t.id)} /> {t.name}</label>)}
        </div>
      </fieldset>
      <div className="flex gap-2 md:col-span-2">
        <button type="submit" className="rounded bg-moss-900 px-3 py-1 text-cream">Lưu gói</button>
        <button type="button" className="rounded border px-3 py-1" onClick={onCancel}>Hủy</button>
      </div>
    </form>
  );
}

// ---------- Tab 4: dịch vụ thêm (FR06.04) ----------
function Addons() {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const res = await api('/api/admin/addons');
    return res.ok ? setItems(res.data) : setMsg({ type: 'error', text: errorText(res) });
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(f) {
    const body = {
      name: f.name, description: f.description || null, price: Number(f.price), unit: f.unit,
      maxQuantity: f.maxQuantity === '' || f.maxQuantity == null ? null : Number(f.maxQuantity), limitScope: f.limitScope,
      priceOnRequest: f.priceOnRequest, requiresConfirmation: f.requiresConfirmation, isActive: f.isActive,
    };
    if (!f.id) body.code = f.code;
    const res = await api(f.id ? `/api/admin/addons/${f.id}` : '/api/admin/addons', { method: f.id ? 'PATCH' : 'POST', body });
    if (!res.ok) return setMsg({ type: 'error', text: errorText(res) });
    setEditing(null);
    setMsg({ type: 'ok', text: `Đã lưu dịch vụ ${res.data.name}` });
    return load();
  }

  if (!items) return <Notice msg={msg} />;
  return (
    <div className="mt-4">
      <Notice msg={msg} />
      <div className="mt-3 overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-moss-900 text-left text-cream">
            <tr><th className="px-3 py-2">Dịch vụ</th><th>Giá</th><th>Giới hạn</th><th>Lễ tân xác nhận</th><th>Trạng thái</th><th /></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t">
                <td className="px-3 py-2"><span className="font-medium">{a.name}</span><br /><span className="text-xs text-moss-900/60">{a.description}</span></td>
                <td>{a.priceOnRequest ? 'Theo tình trạng' : `${vnd(a.price)} đ ${UNIT_LABEL[a.unit]}`}</td>
                <td>{a.maxQuantity ? `${a.maxQuantity} / ${SCOPE_LABEL[a.limitScope]}` : '—'}</td>
                <td>{a.requiresConfirmation ? 'Có' : '—'}</td>
                <td>{a.isActive ? 'Đang bán' : 'Tạm ẩn'}</td>
                <td className="pr-3 text-right"><button type="button" className="underline" onClick={() => setEditing({ ...a, description: a.description || '', maxQuantity: a.maxQuantity ?? '' })}>Sửa</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="mt-3 rounded border px-3 py-1 text-sm" onClick={() => setEditing({
        code: '', name: '', description: '', price: 0, unit: 'per_unit', maxQuantity: 1, limitScope: 'per_booking',
        priceOnRequest: false, requiresConfirmation: false, isActive: true,
      })}>Thêm dịch vụ</button>
      {editing && <AddonForm addon={editing} onSave={save} onCancel={() => setEditing(null)} />}
    </div>
  );
}

function AddonForm({ addon, onSave, onCancel }) {
  const [f, setF] = useState(addon);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form className="mt-4 grid gap-3 rounded-lg bg-white p-4 text-sm shadow-sm md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
      <h2 className="font-semibold md:col-span-2">{f.id ? `Sửa dịch vụ ${addon.name}` : 'Thêm dịch vụ'}</h2>
      {!f.id && <label>Mã dịch vụ (chữ thường, số, _)<input required value={f.code} onChange={set('code')} pattern="[a-z][a-z0-9_]{2,29}" className="mt-1 w-full rounded border px-2 py-1" /></label>}
      <label>Tên dịch vụ<input required value={f.name} onChange={set('name')} className="mt-1 w-full rounded border px-2 py-1" /></label>
      <label className="md:col-span-2">Mô tả<input value={f.description} onChange={set('description')} maxLength={300} className="mt-1 w-full rounded border px-2 py-1" /></label>
      <div className="flex gap-2">
        <label className="flex-1">Giá (đ)<input type="number" min={0} step={1000} required value={f.price} onChange={set('price')} className="mt-1 w-full rounded border px-2 py-1" /></label>
        <label>Đơn vị tính
          <select value={f.unit} onChange={set('unit')} className="mt-1 block rounded border px-2 py-1">
            <option value="per_unit">Lượt</option><option value="per_person_night">Người / đêm</option><option value="per_booking">Đơn</option>
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <label>Tối đa<input type="number" min={1} max={50} value={f.maxQuantity} onChange={set('maxQuantity')} className="mt-1 block w-20 rounded border px-2 py-1" /></label>
        <label>Tính theo
          <select value={f.limitScope} onChange={set('limitScope')} className="mt-1 block rounded border px-2 py-1">
            <option value="per_booking">Mỗi đơn</option><option value="per_room">Mỗi phòng</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-4 md:col-span-2">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.priceOnRequest} onChange={set('priceOnRequest')} /> Giá theo tình trạng</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.requiresConfirmation} onChange={set('requiresConfirmation')} /> Lễ tân xác nhận</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.isActive} onChange={set('isActive')} /> Đang bán</label>
      </div>
      <div className="flex gap-2 md:col-span-2">
        <button type="submit" className="rounded bg-moss-900 px-3 py-1 text-cream">Lưu dịch vụ</button>
        <button type="button" className="rounded border px-3 py-1" onClick={onCancel}>Hủy</button>
      </div>
    </form>
  );
}

export default function PricingAdmin() {
  const [token, setTok] = useState(undefined);
  const [tab, setTab] = useState(0);
  useEffect(() => setTok(getToken()), []);

  if (token === undefined) return null;
  if (!token) return <AdminTokenBox onSaved={() => setTok(getToken())} />;
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Mục bảng giá" className="flex flex-wrap gap-1">
          {TABS.map((t, i) => (
            <button key={t} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
              className={`rounded px-3 py-1.5 text-sm ${tab === i ? 'bg-moss-900 text-cream' : 'bg-white text-moss-900 shadow-sm'}`}>{t}</button>
          ))}
        </div>
        <button type="button" className="text-sm underline" onClick={() => { setToken(null); setTok(null); }}>Đăng xuất</button>
      </div>
      <div role="tabpanel">
        {tab === 0 && <RateGrid />}
        {tab === 1 && <Seasons />}
        {tab === 2 && <RatePlans />}
        {tab === 3 && <Addons />}
      </div>
    </div>
  );
}
