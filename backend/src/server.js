const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { startReleaseJob } = require('./modules/bookings/bookings.jobs');

app.listen(config.port, () => {
  logger.info('server_started', { port: config.port, env: config.env, docs: `http://localhost:${config.port}/api/docs` });
});

startReleaseJob({ intervalMs: config.booking.releaseIntervalMs }); // MB01-102

// MB01-87: ghi lại lỗi không bắt được trước khi tiến trình dừng
process.on('unhandledRejection', (reason) => {
  logger.error('unhandled_rejection', { err: reason instanceof Error ? reason : new Error(String(reason)) });
});
process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', { err });
  process.exit(1);
});
