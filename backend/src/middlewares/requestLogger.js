const crypto = require('crypto');
const logger = require('../utils/logger');

const ID_RE = /^[A-Za-z0-9._-]{1,40}$/;

/**
 * MB01-87: Gắn mã yêu cầu (X-Request-Id) cho mỗi request và ghi 1 dòng log khi trả kết quả:
 * phương thức, đường dẫn, mã trạng thái, thời gian xử lý, người dùng, IP.
 * Mã yêu cầu được trả lại ở header và trong thân lỗi 500 để tra log khi khách báo lỗi.
 */
function requestLogger(log = logger) {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    req.id = incoming && ID_RE.test(incoming) ? incoming : crypto.randomUUID();
    res.set('X-Request-Id', req.id);
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Math.round(Number(process.hrtime.bigint() - start) / 1e5) / 10;
      const lvl = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      log[lvl]('request', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs,
        userId: req.user?.id ?? null,
        ip: req.ip,
      });
    });
    next();
  };
}

module.exports = { requestLogger };
