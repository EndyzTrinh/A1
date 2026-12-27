import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_TABS, CANCEL_REASONS, statusBadge, cancelPolicy, cancelPayload, cancelFailure, formatDeadline } from './bookingHistory.mjs';

test('3 tab đúng thứ tự: sắp tới, đã hoàn thành, đã hủy', () => {
  assert.deepEqual(BOOKING_TABS.map((t) => t.key), ['upcoming', 'completed', 'cancelled']);
});

test('nhãn trạng thái đơn, đơn trả online chờ thanh toán nhắc thanh toán', () => {
  assert.equal(statusBadge({ status: 'confirmed', paymentStatus: 'unpaid' }).label, 'Đã xác nhận');
  assert.equal(statusBadge({ status: 'pending_payment', paymentStatus: 'unpaid' }).label, 'Chờ thanh toán');
  assert.equal(statusBadge({ status: 'cancelled', paymentStatus: 'paid' }).label, 'Đã hủy');
  assert.equal(statusBadge({ status: 'expired' }).label, 'Hết hạn giữ phòng');
  assert.equal(statusBadge({ status: 'completed' }).label, 'Đã hoàn thành');
  assert.equal(statusBadge({ status: 'lạ' }).label, 'lạ');
});

test('5 lý do hủy khớp backend', () => {
  assert.deepEqual(CANCEL_REASONS.map((r) => r.value), ['change_plan', 'found_other', 'booking_mistake', 'health', 'other']);
});

test('báo giá hủy miễn phí: hoàn đủ, ghi hạn miễn phí', () => {
  const p = cancelPolicy({ policy: 'free', paidAmount: 3000000, cancelFee: 0, refundAmount: 3000000, freeCancelUntil: '2027-01-19T07:00:00.000Z' });
  assert.equal(p.free, true);
  assert.match(p.text, /miễn phí/i);
});

test('báo giá có phí: nêu rõ không hoàn gói không hoàn hủy', () => {
  assert.equal(cancelPolicy({ policy: 'non_refundable', cancelFee: 3000000, refundAmount: 0, paidAmount: 3000000, freeCancelUntil: null }).free, false);
  assert.match(cancelPolicy({ policy: 'late_fee', cancelFee: 1000000, refundAmount: 2000000, paidAmount: 3000000 }).text, /đêm đầu/);
  assert.match(cancelPolicy({ policy: 'non_refundable', cancelFee: 1, refundAmount: 0, paidAmount: 1 }).text, /không hoàn/i);
});

test('hạn hủy miễn phí hiện theo giờ Việt Nam', () => {
  assert.equal(formatDeadline('2027-01-19T07:00:00.000Z'), '14:00, 19/01/2027');
  assert.equal(formatDeadline(null), '');
});

test('nội dung gửi hủy: có số tiền hoàn mong đợi, ghi chú trống thì bỏ', () => {
  assert.deepEqual(cancelPayload({ reason: 'health', note: '  ', refundAmount: 500 }), { reason: 'health', expectedRefund: 500 });
  assert.deepEqual(cancelPayload({ reason: 'other', note: ' Đổi lịch ', refundAmount: 0 }), { reason: 'other', note: 'Đổi lịch', expectedRefund: 0 });
});

test('lỗi hủy: số tiền hoàn đổi thì trả báo giá mới để khách xem lại', () => {
  const quote = { policy: 'late_fee', cancelFee: 1, refundAmount: 2, paidAmount: 3 };
  assert.deepEqual(cancelFailure({ status: 409, error: { code: 'CANCEL_QUOTE_CHANGED', message: 'x', details: quote } }), { requote: quote, message: 'Số tiền hoàn đã thay đổi, vui lòng xem lại rồi xác nhận hủy' });
  assert.equal(cancelFailure({ status: 422, error: { code: 'CANCEL_NOT_ALLOWED', message: 'Đã qua ngày nhận phòng' } }).message, 'Đã qua ngày nhận phòng');
  assert.match(cancelFailure({ status: 0, error: { message: 'Không kết nối được API' } }).message, /Không kết nối/);
  assert.match(cancelFailure({ status: 500 }).message, /thử lại/);
});
