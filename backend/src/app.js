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
const { requestLogger } = require('./middlewares/requestLogger');
const { notFoundRoute, errorHandler } = require('./middlewares/errorHandler');

const openapi = YAML.parse(fs.readFileSync(path.join(__dirname, 'docs/openapi.yaml'), 'utf8'));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(requestLogger()); // MB01-87: mã yêu cầu + log mỗi request
app.use(helmet()); // cấu hình chi tiết + Rate Limiter ở MB01-89
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok' });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/api/openapi.json', (req, res) => res.json(openapi));

app.use('/api', roomsRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', auditRoutes);
app.use('/api/admin', usersRoutes);
app.use('/api/admin', ratesRoutes); // MB01-42
app.use('/api/me', favoritesRoutes); // MB01-43

app.use(notFoundRoute);
app.use(errorHandler);

module.exports = app;
