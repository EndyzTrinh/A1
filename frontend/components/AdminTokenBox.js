'use client';

import { useState } from 'react';
import { setToken } from '@/lib/clientApi';

// Ô dán Access Token tạm thời cho trang quản trị, dùng tới khi có API đăng nhập (MB01-83).
export default function AdminTokenBox({ onSaved, email = 'admin@moclam.local', role = 'Quản trị viên' }) {
  const [value, setValue] = useState('');
  return (
    <div className="mt-6 rounded-lg bg-white p-5 text-sm shadow-sm">
      <p className="font-semibold">Cần đăng nhập bằng tài khoản {role}</p>
      <p className="mt-1 text-moss-900/70">
        API đăng nhập (MB01-83) chưa xong. Trong lúc chờ, chạy <code className="rounded bg-cream px-1">npm run dev:token -- {email}</code>{' '}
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
