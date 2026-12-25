// MB01-92: thẻ chính sách của gói giá ở trang chi tiết phòng. Chạy: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { planTags, soldOutDates, calendarRanges } from './ratePlans.mjs';

const flexible = { refundable: true, freeCancelHours: 48, includesBreakfast: false, allowPayAtHotel: true };

describe('thẻ chính sách của gói giá', () => {
  test('gói linh hoạt: hủy miễn phí, trả tại khách sạn', () => {
    assert.deepEqual(planTags(flexible), ['Hủy miễn phí trước 48 giờ', 'Trả tại khách sạn']);
  });
  test('gói kèm ăn sáng: có ăn sáng, không trả tại khách sạn', () => {
    assert.deepEqual(planTags({ ...flexible, includesBreakfast: true, allowPayAtHotel: false }), ['Hủy miễn phí trước 48 giờ', 'Kèm ăn sáng']);
  });
  test('gói không hoàn hủy', () => {
    assert.deepEqual(planTags({ refundable: false, freeCancelHours: null, includesBreakfast: false, allowPayAtHotel: false }), ['Không hoàn hủy']);
  });
});

describe('lịch phòng trống', () => {
  test('chia 365 ngày thành các đoạn tối đa 62 ngày, liền nhau, không quá khứ', () => {
    const ranges = calendarRanges('2026-12-23', 365);
    assert.equal(ranges[0].from, '2026-12-23');
    for (const r of ranges) assert.ok(r.to > r.from);
    ranges.slice(1).forEach((r, i) => assert.equal(r.from, ranges[i].to));
    assert.equal(ranges.at(-1).to, '2027-12-23');
  });
  test('lấy ngày hết phòng từ các đoạn lịch', () => {
    const parts = [{ nights: [{ date: '2027-01-01', soldOut: false }, { date: '2027-01-02', soldOut: true }] }, { nights: [{ date: '2027-01-03', soldOut: true }] }];
    assert.deepEqual(soldOutDates(parts), ['2027-01-02', '2027-01-03']);
  });
});
