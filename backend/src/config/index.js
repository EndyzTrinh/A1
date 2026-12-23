const path = require('path');
const dotenv = require('dotenv');

// Đọc .env ở thư mục backend trước, sau đó .env ở gốc repo (giá trị đã có không bị ghi đè)
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';

const config = {
  env,
  port: Number(process.env.PORT) || 4000,
  databaseUrl:
    env === 'test'
      ? process.env.DATABASE_URL_TEST || 'postgresql://boutique:boutique@localhost:5432/boutique_test'
      : process.env.DATABASE_URL || 'postgresql://boutique:boutique@localhost:5432/boutique',
  jwtSecret: process.env.JWT_SECRET || (env === 'production' ? undefined : 'dev-only-secret-doi-khi-trien-khai'),
  // MB01-89: giới hạn tốc độ; mỗi cửa sổ tính theo phút. Khi chạy test đặt rất cao để không cản các bài test khác.
  rateLimit: {
    windowMs: (Number(process.env.RATE_LIMIT_WINDOW_MIN) || 15) * 60 * 1000,
    global: Number(process.env.RATE_LIMIT_GLOBAL) || (env === 'test' ? 1e6 : 1000), // mọi API, mỗi IP
    login: Number(process.env.RATE_LIMIT_LOGIN) || (env === 'test' ? 1e6 : 10), // đăng nhập sai, mỗi IP + email
    promo: Number(process.env.RATE_LIMIT_PROMO) || (env === 'test' ? 1e6 : 10), // nhập mã ưu đãi không tồn tại, mỗi IP
    authSensitive: Number(process.env.RATE_LIMIT_AUTH) || (env === 'test' ? 1e6 : 20), // đăng ký, quên mật khẩu..., mỗi IP
  },
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(','),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  // Số lớp proxy phía trước (Nginx trên VPS = 1) để lấy đúng IP khách trong log; dev = false
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : false,
  timezone: 'Asia/Ho_Chi_Minh',
  booking: {
    maxNights: 30, // BR06
    maxDaysAhead: 365, // BR06
    releaseIntervalMs: (Number(process.env.BOOKING_RELEASE_SEC) || 30) * 1000, // MB01-102: chu kỳ nhả giỏ hết hạn giữ
    maxRoomsPerBooking: 3, // BR08
    alternativeDateRange: 3, // UC06 luồng 6a: gợi ý ±3 ngày
  },
  tokens: {
    accessMinutes: 15, // Access Token (JWT) sống ngắn
    refreshDays: 7, // Refresh Token; đăng nhập lại sau 7 ngày không hoạt động
    inviteHours: 72, // giả định: lời mời nhân viên hiệu lực 72 giờ
    resetPasswordMinutes: 30, // BR04
  },
};

if (!config.jwtSecret) {
  throw new Error('Thiếu JWT_SECRET trong biến môi trường');
}

module.exports = config;
