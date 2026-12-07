'use client';

import { useId, useState } from 'react';

/** Input/Text theo Figma: nhãn trên, lỗi dưới (đỏ, có aria-describedby). type=password có nút Hiện/Ẩn. */
export default function Field({ label, error, hint, type = 'text', ...props }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  const describedBy = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input id={id} type={isPw && show ? 'text' : type} aria-invalid={error ? true : undefined}
          aria-describedby={describedBy} className={`field ${isPw ? 'pr-16' : ''}`} {...props} />
        {isPw && (
          <button type="button" onClick={() => setShow(!show)} aria-pressed={show}
            className="absolute right-1 top-1/2 min-h-11 -translate-y-1/2 px-3 text-sm font-semibold text-moss-900">
            {show ? 'Ẩn' : 'Hiện'}
          </button>
        )}
      </div>
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-ink-2">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-sm text-error">{error}</p>}
    </div>
  );
}
