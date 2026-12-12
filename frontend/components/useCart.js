'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cartApi, clearCartRef, loadCartRef, setAdding } from '@/lib/bookingCart';
import { holdPhase, secondsUntil } from '@/lib/cart.mjs';

const GONE = ['HOLD_EXPIRED', 'CART_CLOSED', 'NOT_FOUND'];

/**
 * Giỏ hiện tại và đồng hồ giữ phòng.
 * status: loading | ready | empty | expired | error. Hạn giữ tính từ secondsLeft của API để không lệ thuộc giờ máy khách.
 */
export default function useCart() {
  const [state, setState] = useState({ status: 'loading', cart: null, message: '' });
  const [seconds, setSeconds] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const expiresAt = useRef(0);

  const apply = useCallback((cart) => {
    expiresAt.current = Date.now() + cart.secondsLeft * 1000;
    setSeconds(cart.secondsLeft);
    setState({ status: cart.secondsLeft > 0 ? 'ready' : 'expired', cart, message: '' });
  }, []);

  const fail = useCallback((res) => {
    if (!GONE.includes(res.error?.code)) return false;
    clearCartRef();
    setState({ status: res.error.code === 'HOLD_EXPIRED' ? 'expired' : 'empty', cart: null, message: res.error.message });
    return true;
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setAdding(false); // quay lại giỏ thì thôi chế độ "Thêm phòng"
      const ref = loadCartRef();
      const res = ref ? await cartApi(ref) : null;
      if (!alive) return;
      if (!res) setState({ status: 'empty', cart: null, message: '' });
      else if (res.ok) apply(res.data);
      else if (!fail(res)) setState({ status: 'error', cart: null, message: res.error?.message || 'Không tải được giỏ đặt phòng' });
    })();
    return () => { alive = false; };
  }, [apply, fail]);

  useEffect(() => {
    if (state.status !== 'ready') return undefined;
    const timer = setInterval(() => {
      const left = secondsUntil(expiresAt.current);
      setSeconds(left);
      if (holdPhase(left) === 'expired') {
        clearCartRef();
        setState((s) => ({ ...s, status: 'expired' }));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state.status]);

  /** Sửa giỏ (path, options của API giỏ); mỗi lúc chỉ một thay đổi nên các nút khóa khi busy. */
  const change = useCallback(async (path, options) => {
    const ref = loadCartRef();
    if (!ref) return false;
    setBusy(true);
    setError('');
    const res = await cartApi(ref, path, options);
    setBusy(false);
    if (res.ok && res.data) apply(res.data);
    else if (res.ok) {
      clearCartRef();
      setState({ status: 'empty', cart: null, message: 'Đã hủy giỏ và nhả phòng.' });
    } else if (!fail(res)) setError(res.error?.message || 'Không cập nhật được giỏ');
    return res.ok;
  }, [apply, fail]);

  return { ...state, seconds, busy, error, change };
}
