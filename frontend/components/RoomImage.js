'use client';

import { useEffect, useRef, useState } from 'react';

// Ảnh hạng phòng trong CSDL (/images/rooms/*.jpg) chưa được bổ sung; khi thiếu ảnh dùng ảnh mẫu.
const FALLBACK = '/images/site/room.jpg';

export default function RoomImage({ src, alt, className = '', priority = false }) {
  const [current, setCurrent] = useState(src || FALLBACK);
  const ref = useRef(null);

  // Ảnh có thể lỗi trước khi React gắn onError (SSR), nên kiểm tra lại sau khi hydrate.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0 && current !== FALLBACK) setCurrent(FALLBACK);
  }, [current]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={current}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      onError={() => current !== FALLBACK && setCurrent(FALLBACK)}
      className={`h-full w-full bg-moss-900/10 object-cover ${className}`}
    />
  );
}
