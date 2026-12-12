const logger = require('../../utils/logger');
const { releaseExpired } = require('./bookings.service');

/**
 * MB01-102: định kỳ nhả phòng của các đơn hết hạn giữ. Chạy ngay khi khởi động (đơn hết hạn lúc server tắt).
 * Nhiều tiến trình cùng chạy vẫn an toàn vì mỗi lần nhả là một câu lệnh SQL nguyên tử.
 * Trả về hàm dừng job, chờ lượt đang chạy xong.
 */
function startReleaseJob({ intervalMs }) {
  let running = null;
  const run = () => {
    if (running) return;
    running = releaseExpired()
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

module.exports = { releaseExpired, startReleaseJob };
