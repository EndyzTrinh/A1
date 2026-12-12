'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, getRefreshToken, getToken, setToken, signOut, tokenPayload } from '@/lib/clientApi';
import { AUTH_ENDPOINTS } from '@/lib/auth';
import Favorites from './Favorites';

const TABS = ['Hồ sơ', 'Đơn đặt phòng', 'Yêu thích'];

export default function Account() {
  const router = useRouter();
  const [token, setTok] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState(0);

  useEffect(() => {
    const t = getToken();
    setTok(t);
    if (!t) return;
    const payload = tokenPayload(t);
    // Access Token hết hạn mà còn Refresh Token thì để api() tự làm mới, không đăng xuất
    if (!payload || (payload.exp && payload.exp * 1000 < Date.now() && !getRefreshToken())) {
      setToken(null);
      setTok(null);
      return;
    }
    api(AUTH_ENDPOINTS.me).then((res) => setProfile(res.ok ? res.data : { email: payload.email, fullName: payload.name, role: payload.role }));
  }, []);

  if (token === undefined) return <p className="mt-6 text-ink-2">Đang tải…</p>;
  if (!token) {
    return (
      <div className="mt-6 max-w-lg rounded-lg border border-line bg-ivory p-6">
        <p className="text-ink-2">Vui lòng đăng nhập để xem hồ sơ và đơn đặt phòng của bạn.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/dang-nhap?next=/tai-khoan" className="btn-primary">Đăng nhập</Link>
          <Link href="/dang-ky" className="btn-secondary">Đăng ký</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-8 md:grid-cols-[220px_1fr]">
      <nav aria-label="Mục tài khoản" className="-mx-5 flex gap-1 overflow-x-auto border-b border-line px-5 md:mx-0 md:flex-col md:border-0 md:px-0" role="tablist">
        {TABS.map((t, i) => (
          <button key={t} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
            className={`min-h-11 shrink-0 px-4 text-left text-[15px] md:rounded ${tab === i ? 'border-b-2 border-brass-700 font-semibold text-moss-900 md:border-0 md:bg-cream' : 'text-ink-2'}`}>
            {t}
          </button>
        ))}
        <button type="button" onClick={async () => { await signOut(); router.push('/'); }} className="min-h-11 shrink-0 px-4 text-left text-[15px] text-error">
          Đăng xuất
        </button>
      </nav>
      <section role="tabpanel" className="rounded-lg border border-line bg-ivory p-6">
        {tab === 0 && (
          <dl className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <dt className="font-semibold text-moss-900">Họ tên</dt><dd className="text-ink-2">{profile?.fullName || '—'}</dd>
            <dt className="font-semibold text-moss-900">Email</dt><dd className="text-ink-2">{profile?.email || '—'}</dd>
            <dt className="font-semibold text-moss-900">Số điện thoại</dt><dd className="text-ink-2">{profile?.phone || '—'}</dd>
          </dl>
        )}
        {tab === 1 && <p className="text-ink-2">Chức năng này sẽ có khi API đặt phòng hoàn thành (Sprint 4).</p>}
        {tab === 2 && <Favorites />}
      </section>
    </div>
  );
}
