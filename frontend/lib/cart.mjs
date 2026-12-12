// MB01-41, 44: quy tắc hiển thị giỏ đặt phòng (hàm thuần, có test trong cart.test.mjs).
const WARNING_SECONDS = 120;

export function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const secondsUntil = (expiresAt, now = Date.now()) => Math.max(0, Math.ceil((expiresAt - now) / 1000));

export function holdPhase(seconds) {
  if (seconds <= 0) return 'expired';
  return seconds <= WARNING_SECONDS ? 'warning' : 'ok';
}

/** Số lượng tối đa của một dịch vụ cho đơn (FR06.04): theo đơn hoặc nhân số phòng. */
export function addonLimit(addon, roomCount) {
  if (addon.maxQuantity === null || addon.maxQuantity === undefined) return 99;
  return addon.limitScope === 'per_room' ? addon.maxQuantity * roomCount : addon.maxQuantity;
}

const UNIT_LABELS = { per_unit: 'suất', per_booking: 'đơn', per_person_night: 'người / ngày' };

export function addonPriceText(addon) {
  if (addon.priceOnRequest) return 'Theo tình trạng phòng';
  const price = `${new Intl.NumberFormat('vi-VN').format(addon.price)} ₫`;
  return UNIT_LABELS[addon.unit] ? `${price} / ${UNIT_LABELS[addon.unit]}` : price;
}

/** { code: quantity } từ các dòng dịch vụ trong giỏ. */
export const addonQuantities = (lines) => Object.fromEntries(lines.map((l) => [l.code, l.quantity]));

/** Danh sách gửi lên PUT /api/carts/:id/addons (thay toàn bộ), bỏ dịch vụ có số lượng 0. */
export const toAddonItems = (quantities) =>
  Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([code, quantity]) => ({ code, quantity }));
