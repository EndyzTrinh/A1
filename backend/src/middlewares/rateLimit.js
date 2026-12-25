// MB01-89: giới hạn tốc độ gọi API (Rate Limiter) chống brute-force và lạm dụng.
// Bộ đếm lưu trong bộ nhớ của tiến trình; khi chạy nhiều bản backend phía sau Nginx
// thì chuyển sang Redis store (REDIS_URL đã có trong .env.example).
const rateLimit = require('express-rate-limit');
const { HttpError } = require('../utils/httpError');

const { ipKeyGenerator } = rateLimit;

/** Trả lỗi 429 cùng định dạng lỗi chung, kèm số giây phải chờ. */
function tooManyRequests(req, res, next) {
  const resetAt = req.rateLimit?.resetTime ? req.rateLimit.resetTime.getTime() : Date.now() + 1000;
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  next(new HttpError(429, 'TOO_MANY_REQUESTS', 'Bạn thao tác quá nhiều lần, vui lòng thử lại sau', { retryAfterSeconds }));
}

/** Tạo một limiter; header RateLimit và Retry-After theo chuẩn IETF draft-7. */
function createLimiter({ windowMs, limit, ...options }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: tooManyRequests,
    ...options,
  });
}

/** Khóa đếm theo IP + email, để kẻ dò mật khẩu một tài khoản bị chặn mà người khác cùng IP không bị ảnh hưởng. */
const ipAndEmailKey = (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email || '').trim().toLowerCase()}`;

/**
 * Bộ limiter theo cấu hình:
 * - global: mọi API, theo IP (rộng, chỉ chặn lạm dụng; Next.js SSR gọi từ một IP nên không đặt thấp)
 * - login: chỉ đếm lần đăng nhập THẤT BẠI theo IP + email (chống brute-force); đăng nhập đúng không bị tính
 * - promo: chỉ đếm lần nhập mã ưu đãi không tồn tại, theo IP (chống dò mã, MB01-112 mục 4)
 * - authSensitive: đăng ký, quên/đặt lại mật khẩu, nhận lời mời, refresh, theo IP
 */
function createLimiters(cfg) {
  return {
    global: createLimiter({ windowMs: cfg.windowMs, limit: cfg.global }),
    login: createLimiter({
      windowMs: cfg.windowMs,
      limit: cfg.login,
      skipSuccessfulRequests: true,
      keyGenerator: ipAndEmailKey,
    }),
    promo: createLimiter({
      windowMs: cfg.windowMs,
      limit: cfg.promo,
      skipSuccessfulRequests: true,
      requestWasSuccessful: (req, res) => !res.locals.wrongPromoCode,
    }),
    authSensitive: createLimiter({ windowMs: cfg.windowMs, limit: cfg.authSensitive }),
  };
}

module.exports = { createLimiter, createLimiters, tooManyRequests };
