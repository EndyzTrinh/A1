'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken, tokenPayload } from '@/lib/clientApi';

const ROLE_LABEL = { guest: 'Khách', receptionist: 'Lễ tân', admin: 'Quản trị viên' };
const STATUS = {
  active: { label: 'Hoạt động', cls: 'bg-green-100 text-green-800' },
  locked: { label: 'Đã khóa', cls: 'bg-red-100 text-red-700' },
  invited: { label: 'Chờ kích hoạt', cls: 'bg-brass-500/20 text-brass-700' },
};
const STAFF = ['receptionist', 'admin'];
const formatDate = (s) => (s ? new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function TokenBox({ onSaved }) {
  const [value, setValue] = useState('');
  return (
    <div className="mt-6 rounded-lg bg-white p-5 text-sm shadow-sm">
      <p className="font-semibold">Cần đăng nhập bằng tài khoản Quản trị viên</p>
      <p className="mt-1 text-moss-900/70">
        API đăng nhập (MB01-83) chưa xong. Trong lúc chờ, chạy <code className="rounded bg-cream px-1">npm run dev:token -- admin@moclam.local</code>{' '}
        trong thư mục backend rồi dán token vào đây (chỉ dùng ở máy dev).
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            setToken(value.trim());
            onSaved();
          }
        }}
      >
        <input aria-label="Access Token" value={value} onChange={(e) => setValue(e.target.value)} placeholder="eyJhbGciOi..." className="flex-1 rounded border px-2 py-1 font-mono text-xs" />
        <button type="submit" className="rounded bg-moss-900 px-3 py-1 text-cream">Dùng token</button>
      </form>
    </div>
  );
}

function InviteForm({ onDone, onCancel }) {
  const [form, setForm] = useState({ fullName: '', email: '', role: 'receptionist' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const res = await api('/api/admin/users/invite', { method: 'POST', body: form });
    setBusy(false);
    if (!res.ok) return setError(res.error?.message || 'Không gửi được lời mời');
    return onDone(res.data);
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 rounded-lg bg-white p-4 text-sm shadow-sm md:grid-cols-[1fr_1fr_160px_auto]">
      <input required aria-label="Họ tên" placeholder="Họ tên nhân viên" value={form.fullName} onChange={set('fullName')} className="rounded border px-2 py-1" />
      <input required type="email" aria-label="Email" placeholder="email@khachsan.vn" value={form.email} onChange={set('email')} className="rounded border px-2 py-1" />
      <select aria-label="Vai trò" value={form.role} onChange={set('role')} className="rounded border px-2 py-1">
        <option value="receptionist">Lễ tân</option>
        <option value="admin">Quản trị viên</option>
      </select>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="rounded bg-moss-900 px-3 py-1 text-cream disabled:opacity-50">Gửi lời mời</button>
        <button type="button" onClick={onCancel} className="rounded border px-3 py-1">Hủy</button>
      </div>
      {error && <p className="text-red-700 md:col-span-4">{error}</p>}
    </form>
  );
}

function PermissionMatrix() {
  const [matrix, setMatrix] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api('/api/admin/permissions/matrix').then((res) => (res.ok ? setMatrix(res.data) : setError(res.error?.message)));
  }, []);
  if (error) return <p className="mt-4 rounded bg-red-50 p-4 text-red-700">{error}</p>;
  if (!matrix) return <p className="mt-4 text-sm">Đang tải ma trận quyền…</p>;
  return (
    <div className="mt-4 overflow-x-auto rounded-lg bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-moss-900 text-left text-cream">
          <tr>
            <th className="px-3 py-2">Nhóm</th>
            <th className="px-3 py-2">Chức năng</th>
            {matrix.roles.map((r) => <th key={r.code} className="px-3 py-2 text-center">{r.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.permissions.map((p) => (
            <tr key={p.code} className="border-t">
              <td className="px-3 py-2 text-moss-900/70">{p.module}</td>
              <td className="px-3 py-2">{p.name}</td>
              {matrix.roles.map((r) => (
                <td key={r.code} className="px-3 py-2 text-center" aria-label={p.roles[r.code] ? 'Có quyền' : 'Không có quyền'}>
                  {p.roles[r.code] ? '✓' : '–'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="p-3 text-xs text-moss-900/60">Ma trận theo BR05; thay đổi quyền chi tiết cần Phiếu yêu cầu thay đổi gửi CCB.</p>
    </div>
  );
}

export default function UsersAdmin() {
  const [token, setTok] = useState(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('users');
  const [filters, setFilters] = useState({ q: '', role: '', status: '', page: 1 });
  const [list, setList] = useState({ data: [], meta: null });
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    setTok(getToken());
    setReady(true);
  }, []);

  const me = token ? tokenPayload(token) : null;
  const isAdmin = me?.role === 'admin';

  const load = useCallback(async () => {
    if (!token || !isAdmin) return;
    const res = await api('/api/admin/users', { params: { ...filters, pageSize: 20 } });
    if (res.status === 401) {
      setToken(null);
      setTok(null);
      return;
    }
    if (!res.ok) {
      setError(res.error?.message);
      return;
    }
    setError(null);
    setList({ data: res.data, meta: res.meta });
  }, [token, isAdmin, filters]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(promise, message) {
    const res = await promise;
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error?.message || 'Thao tác không thành công' });
      return;
    }
    setNotice({ type: 'ok', text: message(res.data) });
    load();
  }

  const changeRole = (u, role) => act(
    api(`/api/admin/users/${u.id}/role`, { method: 'PATCH', body: { role } }),
    () => `Đã đổi ${u.fullName} sang vai trò ${ROLE_LABEL[role]}.`,
  );
  const toggleLock = (u) => {
    const status = u.status === 'locked' ? 'active' : 'locked';
    if (status === 'locked' && !window.confirm(`Khóa tài khoản ${u.email}? Người này bị đăng xuất ngay.`)) return;
    act(
      api(`/api/admin/users/${u.id}/status`, { method: 'PATCH', body: { status } }),
      () => `${status === 'locked' ? 'Đã khóa' : 'Đã mở khóa'} tài khoản ${u.email}.`,
    );
  };
  const resetPassword = (u) => act(
    api(`/api/admin/users/${u.id}/reset-password`, { method: 'POST' }),
    (d) => `Đã tạo link đặt lại mật khẩu cho ${u.email} (hiệu lực 30 phút).${d.resetUrl ? ` Link thử: ${d.resetUrl}` : ''}`,
  );

  if (!ready) return null;
  if (!token) return <TokenBox onSaved={() => setTok(getToken())} />;

  const setFilter = (k) => (e) => setFilters({ ...filters, [k]: e.target.value, page: 1 });
  const meta = list.meta;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 text-sm" role="tablist">
          {isAdmin && (
            <button type="button" role="tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}
              className={`rounded px-3 py-1 ${tab === 'users' ? 'bg-moss-900 text-cream' : 'border'}`}>Người dùng</button>
          )}
          <button type="button" role="tab" aria-selected={tab === 'matrix' || !isAdmin} onClick={() => setTab('matrix')}
            className={`rounded px-3 py-1 ${tab === 'matrix' || !isAdmin ? 'bg-moss-900 text-cream' : 'border'}`}>Ma trận quyền</button>
        </div>
        <div className="flex items-center gap-3 text-xs text-moss-900/70">
          <span>Đang dùng vai trò: <b>{ROLE_LABEL[me?.role] || 'không rõ'}</b></span>
          <button type="button" className="underline" onClick={() => { setToken(null); setTok(null); }}>Đăng xuất</button>
        </div>
      </div>

      {notice && (
        <p className={`mt-4 break-all rounded p-3 text-sm ${notice.type === 'ok' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
          {notice.text}
        </p>
      )}

      {(tab === 'matrix' || !isAdmin) && <PermissionMatrix />}

      {isAdmin && tab === 'users' && (
        <>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <input aria-label="Tìm kiếm" placeholder="Tìm tên, email, SĐT" value={filters.q} onChange={setFilter('q')} className="min-w-56 flex-1 rounded border px-2 py-1" />
            <select aria-label="Lọc vai trò" value={filters.role} onChange={setFilter('role')} className="rounded border px-2 py-1">
              <option value="">Mọi vai trò</option>
              {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select aria-label="Lọc trạng thái" value={filters.status} onChange={setFilter('status')} className="rounded border px-2 py-1">
              <option value="">Mọi trạng thái</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button type="button" onClick={() => setInviting(true)} className="rounded bg-brass-500 px-3 py-1 text-moss-900">+ Mời nhân viên</button>
          </div>

          {inviting && (
            <InviteForm
              onCancel={() => setInviting(false)}
              onDone={(d) => {
                setInviting(false);
                setNotice({
                  type: 'ok',
                  text: `Đã mời ${d.user.email} làm ${ROLE_LABEL[d.user.role]}, lời mời hết hạn ${formatDate(d.inviteExpiresAt)}.${d.inviteUrl ? ` Link kích hoạt thử: ${d.inviteUrl}` : ''}`,
                });
                load();
              }}
            />
          )}

          {error && <p className="mt-4 rounded bg-red-50 p-4 text-red-700">{error}</p>}

          <div className="mt-4 overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-moss-900 text-left text-cream">
                <tr>
                  <th className="px-3 py-2">Họ tên</th>
                  <th className="px-3 py-2">Email / SĐT</th>
                  <th className="px-3 py-2">Vai trò</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2">Đăng nhập gần nhất</th>
                  <th className="px-3 py-2">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((u) => {
                  const self = String(u.id) === String(me?.sub);
                  const staff = STAFF.includes(u.role);
                  return (
                    <tr key={u.id} className="border-t align-top">
                      <td className="px-3 py-2">{u.fullName}{self && <span className="ml-1 text-xs text-moss-900/60">(bạn)</span>}</td>
                      <td className="px-3 py-2">{u.email}<div className="text-xs text-moss-900/60">{u.phone || ''}</div></td>
                      <td className="px-3 py-2">
                        {staff && !self ? (
                          <select aria-label={`Vai trò của ${u.email}`} value={u.role} onChange={(e) => changeRole(u, e.target.value)} className="rounded border px-1 py-0.5">
                            <option value="receptionist">Lễ tân</option>
                            <option value="admin">Quản trị viên</option>
                          </select>
                        ) : ROLE_LABEL[u.role]}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-2 py-0.5 text-xs ${STATUS[u.status]?.cls || ''}`}>{STATUS[u.status]?.label || u.status}</span>
                      </td>
                      <td className="px-3 py-2 text-xs">{formatDate(u.lastLoginAt)}</td>
                      <td className="space-x-2 px-3 py-2 text-xs">
                        {!self && u.status !== 'invited' && (
                          <>
                            <button type="button" className="underline" onClick={() => toggleLock(u)}>{u.status === 'locked' ? 'Mở khóa' : 'Khóa'}</button>
                            <button type="button" className="underline" onClick={() => resetPassword(u)}>Đặt lại mật khẩu</button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {list.data.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-6 text-center">Không có người dùng phù hợp.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="mt-3 flex items-center justify-end gap-2 text-sm">
              <button type="button" disabled={meta.page <= 1} onClick={() => setFilters({ ...filters, page: meta.page - 1 })} className="rounded border px-2 py-0.5 disabled:opacity-40">‹</button>
              <span>Trang {meta.page}/{meta.totalPages} · {meta.total} người dùng</span>
              <button type="button" disabled={meta.page >= meta.totalPages} onClick={() => setFilters({ ...filters, page: meta.page + 1 })} className="rounded border px-2 py-0.5 disabled:opacity-40">›</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
