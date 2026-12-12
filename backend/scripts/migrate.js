// Chạy các file SQL trong database/migrations theo thứ tự tên file.
// node scripts/migrate.js          -> áp các migration chưa chạy
// node scripts/migrate.js --reset  -> xóa toàn bộ schema public rồi chạy lại (chỉ dùng ở dev/test)
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const { pool } = require('../src/db');

const DIR = path.resolve(__dirname, '../../database/migrations');

async function migrate({ reset = false } = {}) {
  if (reset) {
    if (config.env === 'production') throw new Error('Không được reset CSDL production');
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(200) PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const done = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`✓ ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`${file}: ${err.message}`, { cause: err });
    } finally {
      client.release();
    }
  }
}

module.exports = migrate;

if (require.main === module) {
  migrate({ reset: process.argv.includes('--reset') })
    .then(() => pool.end())
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
