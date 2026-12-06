// Chạy trước toàn bộ test: dựng lại CSDL test (DATABASE_URL_TEST) từ migration + seed.
module.exports = async () => {
  process.env.NODE_ENV = 'test';
  const migrate = require('../scripts/migrate');
  const seed = require('../scripts/seed');
  const { pool } = require('../src/db');
  await migrate({ reset: true });
  await seed();
  await pool.end();
};
