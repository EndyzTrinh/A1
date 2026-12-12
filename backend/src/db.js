const { Pool, types } = require('pg');
const config = require('./config');

// Giữ cột DATE dạng chuỗi YYYY-MM-DD, tránh lệch múi giờ khi đổi sang Date
types.setTypeParser(1082, (v) => v);
// NUMERIC -> number (diện tích, % phụ thu)
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

const pool = new Pool({ connectionString: config.databaseUrl });

/** Chạy fn(client) trong một giao dịch; lỗi thì ROLLBACK và ném lại. */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  withTransaction,
};
