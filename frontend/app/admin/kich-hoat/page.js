import { Suspense } from 'react';
import AcceptInvite from './AcceptInvite';

export const metadata = { title: 'Kích hoạt tài khoản nhân viên – Mộc Lam Boutique Hotel' };

// Trang mở từ link lời mời (FR01.07, BR05): nhân viên đặt mật khẩu để kích hoạt tài khoản.
export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-4xl">Kích hoạt tài khoản</h1>
      <Suspense fallback={null}><AcceptInvite /></Suspense>
    </div>
  );
}
