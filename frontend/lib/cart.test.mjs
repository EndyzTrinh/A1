// MB01-41, 44: quy tắc hiển thị giỏ đặt phòng. Chạy: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addonLimit, bookingNotice, addonPriceText, addonQuantities, formatCountdown, holdPhase, secondsUntil, toAddonItems } from './cart.mjs';

describe('đồng hồ giữ phòng', () => {
  test('hiển thị phút:giây', () => {
    assert.equal(formatCountdown(581), '09:41');
    assert.equal(formatCountdown(60), '01:00');
    assert.equal(formatCountdown(0), '00:00');
    assert.equal(formatCountdown(-5), '00:00');
  });

  test('số giây còn lại tính từ mốc hết hạn, không âm', () => {
    assert.equal(secondsUntil(10_000, 1_000), 9);
    assert.equal(secondsUntil(10_000, 9_500), 1);
    assert.equal(secondsUntil(10_000, 20_000), 0);
  });

  test('còn từ 2 phút trở xuống thì cảnh báo, hết giây thì hết hạn', () => {
    assert.equal(holdPhase(121), 'ok');
    assert.equal(holdPhase(120), 'warning');
    assert.equal(holdPhase(1), 'warning');
    assert.equal(holdPhase(0), 'expired');
  });
});

describe('dịch vụ thêm', () => {
  const breakfast = { code: 'extra_breakfast', maxQuantity: 4, limitScope: 'per_room', price: 180000, unit: 'per_person_night' };
  const pickup = { code: 'airport_pickup', maxQuantity: 2, limitScope: 'per_booking', price: 450000, unit: 'per_unit' };

  test('giới hạn theo đơn hoặc theo số phòng (FR06.04)', () => {
    assert.equal(addonLimit(pickup, 3), 2);
    assert.equal(addonLimit(breakfast, 2), 8);
    assert.equal(addonLimit({ maxQuantity: null }, 2), 99);
  });

  test('dòng giá ghi đúng đơn vị', () => {
    assert.match(addonPriceText(pickup), /^450\.000 ₫ \/ suất$/);
    assert.match(addonPriceText(breakfast), /^180\.000 ₫ \/ người \/ ngày$/);
    assert.match(addonPriceText({ price: 500000, unit: 'per_booking' }), /^500\.000 ₫ \/ đơn$/);
    assert.equal(addonPriceText({ price: 0, unit: 'per_booking', priceOnRequest: true }), 'Theo tình trạng phòng');
  });

  test('đổi số lượng rồi gửi lên: giữ các dịch vụ khác, bỏ dịch vụ về 0', () => {
    const current = addonQuantities([{ code: 'airport_pickup', quantity: 1 }, { code: 'spa_60', quantity: 2 }]);
    assert.deepEqual(current, { airport_pickup: 1, spa_60: 2 });
    assert.deepEqual(toAddonItems({ ...current, airport_pickup: 0, decoration: 1 }), [
      { code: 'spa_60', quantity: 2 },
      { code: 'decoration', quantity: 1 },
    ]);
  });
});

describe('thông báo ở màn xác nhận đặt phòng (MB01-46)', () => {
  test('trả tại khách sạn: đã xác nhận, thanh toán khi đến', () => {
    const n = bookingNotice({ status: 'confirmed', paymentMethod: 'pay_at_hotel' });
    assert.equal(n.title, 'Đặt phòng đã được xác nhận');
    assert.match(n.text, /khi đến khách sạn/);
  });
  test('chờ thanh toán trực tuyến: nêu cổng thanh toán đã chọn', () => {
    const n = bookingNotice({ status: 'pending_payment', paymentMethod: 'momo' });
    assert.equal(n.title, 'Đơn đang chờ thanh toán');
    assert.match(n.text, /MoMo/);
  });
  test('đơn hết hạn hoặc đã hủy: nói rõ phòng không còn được giữ', () => {
    assert.match(bookingNotice({ status: 'expired', paymentMethod: 'vnpay' }).title, /hết hạn/);
    assert.match(bookingNotice({ status: 'cancelled', paymentMethod: 'vnpay' }).title, /đã hủy/);
  });
});

