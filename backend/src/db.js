const { Pool, types } = require('pg');
const config = require('./config');

// Giữ cột DATE dạng chuỗi YYYY-MM-DD, tránh lệch múi giờ khi đổi sang Date
types.setTypeParser(1082, (v) => v);
// NUMERIC -> number (diện tích, % phụ thu)
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

const pool = new Pool({ connectionString: config.databaseUrl });

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
