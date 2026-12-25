// MB01-40: quy tắc chọn ngày lưu trú. Chạy: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addDays, diffDays, formatStayDate, hasSoldOutNight, isSelectable, monthGrid, pickDate, stayError, todayInHotel } from './stayDates.mjs';

const TODAY = '2026-12-13';

describe('tính ngày không lệch múi giờ', () => {
  test('cộng ngày qua tháng, qua năm (lỗi cũ: chọn 20/12 thì ngày trả vẫn là 20/12)', () => {
    assert.equal(addDays('2026-12-20', 1), '2026-12-21');
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2028-03-01', -1), '2028-02-29');
    assert.equal(diffDays('2026-12-30', '2027-01-02'), 3);
  });

  test('"hôm nay" theo giờ khách sạn, kể cả lúc 0h – 7h khi ngày UTC còn là hôm qua', () => {
    assert.equal(todayInHotel(new Date('2026-12-12T17:30:00Z')), '2026-12-13');
    assert.equal(todayInHotel(new Date('2026-12-12T16:59:00Z')), '2026-12-12');
  });

  test('hiển thị dạng Thứ, ngày/tháng/năm', () => {
    assert.equal(formatStayDate('2026-12-20'), 'CN, 20/12/2026');
    assert.equal(formatStayDate('2026-12-21'), 'T2, 21/12/2026');
    assert.equal(formatStayDate(''), '');
  });
});

describe('ngày được phép chọn (BR06: tối đa 30 đêm, đặt trước 365 ngày)', () => {
  test('nhận phòng: từ hôm nay đến hôm nay + 365', () => {
    const can = (d) => isSelectable(d, { checkin: '', checkout: '' }, 'checkin', TODAY);
    assert.equal(can('2026-12-12'), false);
    assert.equal(can(TODAY), true);
    assert.equal(can(addDays(TODAY, 365)), true);
    assert.equal(can(addDays(TODAY, 366)), false);
  });

  test('trả phòng: tối đa 30 đêm sau ngày nhận; ngày trước đó vẫn bấm được để chọn lại ngày nhận', () => {
    const range = { checkin: '2026-12-20', checkout: '' };
    const can = (d) => isSelectable(d, range, 'checkout', TODAY);
    assert.equal(can('2026-12-21'), true);
    assert.equal(can(addDays('2026-12-20', 30)), true);
    assert.equal(can(addDays('2026-12-20', 31)), false);
    assert.equal(can('2026-12-15'), true);
    assert.equal(can('2026-12-01'), false);
  });

  test('đêm cuối được trả phòng sau mốc 365 ngày', () => {
    const last = addDays(TODAY, 365);
    assert.equal(isSelectable(addDays(last, 2), { checkin: last, checkout: '' }, 'checkout', TODAY), true);
  });
});

describe('bấm vào một ngày trên lịch', () => {
  test('chọn ngày nhận rồi chuyển sang chọn ngày trả, chọn xong thì đóng lịch', () => {
    const first = pickDate({ checkin: '', checkout: '' }, '2026-12-20', 'checkin');
    assert.deepEqual(first, { range: { checkin: '2026-12-20', checkout: '' }, next: 'checkout' });
    assert.deepEqual(pickDate(first.range, '2026-12-23', 'checkout'), { range: { checkin: '2026-12-20', checkout: '2026-12-23' }, next: null });
  });

  test('đổi ngày nhận: giữ ngày trả nếu còn hợp lệ, nếu không thì bỏ', () => {
    const range = { checkin: '2026-12-20', checkout: '2026-12-23' };
    assert.equal(pickDate(range, '2026-12-21', 'checkin').range.checkout, '2026-12-23');
    assert.equal(pickDate(range, '2026-12-23', 'checkin').range.checkout, '');
    assert.equal(pickDate(range, '2026-11-01', 'checkin').range.checkout, '');
  });

  test('đang chọn ngày trả mà bấm ngày trước hoặc bằng ngày nhận thì thành ngày nhận mới', () => {
    const range = { checkin: '2026-12-20', checkout: '' };
    assert.deepEqual(pickDate(range, '2026-12-18', 'checkout'), { range: { checkin: '2026-12-18', checkout: '' }, next: 'checkout' });
    assert.deepEqual(pickDate(range, '2026-12-20', 'checkout'), { range: { checkin: '2026-12-20', checkout: '' }, next: 'checkout' });
  });
});

describe('lịch tháng', () => {
  test('tuần bắt đầu từ thứ Hai, ô trống là null', () => {
    const weeks = monthGrid('2026-12');
    assert.deepEqual(weeks[0], [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    assert.equal(weeks.at(-1)[3], '2026-12-31');
    assert.ok(weeks.every((w) => w.length === 7));
    assert.equal(weeks.flat().filter(Boolean).length, 31);
  });
});

describe('kiểm tra trước khi gửi form', () => {
  test('báo lỗi đúng trường hợp', () => {
    assert.equal(stayError({ checkin: '', checkout: '' }, TODAY), '');
    assert.equal(stayError({ checkin: '', checkout: '' }, TODAY, { required: true }), 'Vui lòng chọn cả ngày nhận và ngày trả phòng');
    assert.equal(stayError({ checkin: '2026-12-20', checkout: '' }, TODAY), 'Vui lòng chọn cả ngày nhận và ngày trả phòng');
    assert.equal(stayError({ checkin: '2026-12-01', checkout: '2026-12-02' }, TODAY), 'Ngày nhận phòng không được ở quá khứ');
    assert.equal(stayError({ checkin: '2026-12-20', checkout: '2026-12-20' }, TODAY), 'Ngày trả phòng phải sau ngày nhận phòng');
    assert.equal(stayError({ checkin: '2026-12-20', checkout: '2027-02-01' }, TODAY), 'Mỗi đơn tối đa 30 đêm');
    assert.equal(stayError({ checkin: '2028-01-01', checkout: '2028-01-02' }, TODAY), 'Chỉ nhận đặt trước tối đa 365 ngày');
    assert.equal(stayError({ checkin: '2026-12-20', checkout: '2026-12-22' }, TODAY), '');
  });
});

describe('đêm hết phòng của một hạng phòng (lỗi: lịch vẫn cho chọn ngày hết phòng)', () => {
  const soldOut = new Set(['2026-12-20', '2026-12-21']);
  const none = { checkin: '', checkout: '' };

  test('không chọn được ngày nhận phòng đang hết phòng', () => {
    assert.equal(isSelectable('2026-12-20', none, 'checkin', TODAY, soldOut), false);
    assert.equal(isSelectable('2026-12-19', none, 'checkin', TODAY, soldOut), true);
    assert.equal(isSelectable('2026-12-22', none, 'checkin', TODAY, soldOut), true);
  });

  test('ngày trả phòng được trùng ngày hết phòng đầu tiên, nhưng không vượt qua nó', () => {
    const range = { checkin: '2026-12-18', checkout: '' };
    assert.equal(isSelectable('2026-12-19', range, 'checkout', TODAY, soldOut), true);
    assert.equal(isSelectable('2026-12-20', range, 'checkout', TODAY, soldOut), true);
    assert.equal(isSelectable('2026-12-21', range, 'checkout', TODAY, soldOut), false);
    assert.equal(isSelectable('2026-12-25', range, 'checkout', TODAY, soldOut), false);
  });

  test('đổi ngày nhận làm khoảng đã chọn cắt qua đêm hết phòng thì bỏ ngày trả', () => {
    const range = { checkin: '2026-12-22', checkout: '2026-12-24' };
    assert.deepEqual(pickDate(range, '2026-12-19', 'checkin', soldOut).range, { checkin: '2026-12-19', checkout: '' });
    assert.deepEqual(pickDate(range, '2026-12-22', 'checkin', soldOut).range, range);
  });

  test('hasSoldOutNight tính các đêm từ ngày nhận đến trước ngày trả', () => {
    assert.equal(hasSoldOutNight('2026-12-19', '2026-12-20', soldOut), false);
    assert.equal(hasSoldOutNight('2026-12-19', '2026-12-21', soldOut), true);
    assert.equal(hasSoldOutNight('2026-12-21', '2026-12-22', soldOut), true);
    assert.equal(hasSoldOutNight('2026-12-22', '2026-12-25', soldOut), false);
  });

  test('báo lỗi trước khi gửi form nếu khoảng ngày có đêm hết phòng', () => {
    const msg = stayError({ checkin: '2026-12-19', checkout: '2026-12-22' }, TODAY, { soldOut });
    assert.match(msg, /hết phòng/);
    assert.equal(stayError({ checkin: '2026-12-22', checkout: '2026-12-24' }, TODAY, { soldOut }), '');
  });
});

