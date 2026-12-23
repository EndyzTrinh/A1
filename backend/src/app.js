const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const YAML = require('yaml');
const swaggerUi = require('swagger-ui-express');
const config = require('./config');
const db = require('./db');
const roomsRoutes = require('./modules/rooms/rooms.routes');
const usersRoutes = require('./modules/users/users.routes');
const authRoutes = require('./modules/auth/auth.routes');
const auditRoutes = require('./modules/audit/audit.routes');
const ratesRoutes = require('./modules/rates/rates.routes');
const favoritesRoutes = require('./modules/favorites/favorites.routes');
const availabilityRoutes = require('./modules/availability/availability.routes');
const pricingRoutes = require('./modules/pricing/pricing.routes');
const cartsRoutes = require('./modules/carts/carts.routes');
const bookingsRoutes = require('./modules/bookings/bookings.routes');
const myBookingsRoutes = require('./modules/bookings/myBookings.routes');
const { requestLogger } = require('./middlewares/requestLogger');
const { createLimiters } = require('./middlewares/rateLimit');
const { notFoundRoute, errorHandler } = require('./middlewares/errorHandler');

const openapi = YAML.parse(fs.readFileSync(path.join(__dirname, 'docs/openapi.yaml'), 'utf8'));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(requestLogger()); // MB01-87: mã yêu cầu + log mỗi request
// MB01-89: header bảo mật. API trả JSON nên chặn nhúng khung và không gửi Referer.
// HSTS chỉ bật ở production (chạy HTTP ở máy dev thì không có tác dụng).
app.use(helmet({
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: config.env === 'production' ? { maxAge: 15552000, includeSubDomains: true } : false,
}));
// CORS chỉ cho các miền trong CORS_ORIGIN; request không có Origin (curl, server gọi server) vẫn được
app.use(cors({
  origin: config.corsOrigin,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Cart-Token'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After'],
  maxAge: 600,
}));
const limiters = createLimiters(config.rateLimit);
app.use('/api', limiters.global);
app.use(express.json({ limit: '100kb' }));
app.post('/api/auth/login', limiters.login); // chống brute-force, đếm theo IP + email
app.post('/api/carts/:id/promotion', limiters.promo); // MB01-115: chống dò mã ưu đãi
app.use(['/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password',
  '/api/auth/accept-invite', '/api/auth/refresh'], limiters.authSensitive);

app.get('/api/health', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok' });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/api/openapi.json', (req, res) => res.json(openapi));

app.use('/api', availabilityRoutes); // MB01-103
app.use('/api', pricingRoutes); // MB01-104
app.use('/api/carts', cartsRoutes); // MB01-100
app.use('/api/bookings', bookingsRoutes); // MB01-105
app.use('/api', roomsRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', auditRoutes);
app.use('/api/admin', usersRoutes);
app.use('/api/admin', ratesRoutes); // MB01-42
app.use('/api/me', favoritesRoutes); // MB01-43
app.use('/api/me', myBookingsRoutes); // MB01-116

app.use(notFoundRoute);
app.use(errorHandler);

module.exports = app;
