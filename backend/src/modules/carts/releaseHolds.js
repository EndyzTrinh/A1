const db = require('../../db');
const logger = require('../../utils/logger');

/**
 * MB01-102: giỏ đang giữ hoặc đơn chờ thanh toán mà chưa trả tiền, đã quá hạn giữ (BR09): chuyển sang expired
 * và xóa khóa phòng, bỏ mã ưu đãi đang áp. Một câu lệnh SQL nên nguyên tử, nhiều tiến trình cùng chạy vẫn an toàn.
 * Trả về số giỏ / đơn vừa hết hạn.
 */
async function releaseExpiredHolds() {
  const { rows } = await db.query(
    `WITH done AS (
       UPDATE bookings SET status = 'expired', updated_at = now()
        WHERE status IN ('holding', 'pending_payment') AND payment_status = 'unpaid' AND hold_expires_at <= now()
       RETURNING id
     ), freed AS (
       DELETE FROM room_locks
        WHERE lock_type = 'hold'
          AND (booking_id IN (SELECT id FROM done) OR (booking_id IS NULL AND expires_at <= now()))
     ), promos AS (
       UPDATE booking_promotions SET status = 'released', released_at = now()
        WHERE status = 'applied' AND booking_id IN (SELECT id FROM done)
     )
     SELECT COUNT(*)::int AS n FROM done`,
  );
  return rows[0].n;
}

/**
 * Chạy ngay khi khởi động (giỏ hết hạn lúc server tắt) rồi lặp lại. Trả về hàm dừng, chờ lượt đang chạy xong.
 */
function startReleaseJob({ intervalMs }) {
  let running = null;
  const run = () => {
    if (running) return;
    running = releaseExpiredHolds()
      .then((count) => count && logger.info('booking_holds_released', { count }))
      .catch((err) => logger.error('booking_release_failed', { err }))
      .finally(() => {
        running = null;
      });
  };
  run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}

module.exports = { releaseExpiredHolds, startReleaseJob };
