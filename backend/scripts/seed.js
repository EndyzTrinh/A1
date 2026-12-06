// Nạp dữ liệu mẫu (database/seeds/*.sql) và tạo tài khoản mẫu cho 3 vai trò.
// Mật khẩu mặc định chỉ dùng ở máy dev; đổi bằng SEED_ADMIN_PASSWORD.
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/utils/password');

const DIR = path.resolve(__dirname, '../../database/seeds');

const SAMPLE_USERS = [
  { fullName: 'Quản trị viên', email: process.env.SEED_ADMIN_EMAIL || 'admin@moclam.local', role: 'admin' },
  { fullName: 'Lễ tân Mộc Lam', email: 'letan@moclam.local', role: 'receptionist' },
  { fullName: 'Khách Mẫu', email: 'khach@moclam.local', role: 'guest', phone: '0900000000' },
];

async function seed() {
  if (config.env === 'production') throw new Error('Không chạy seed trên production');
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM roles');
  if (rows[0].n > 0) {
    console.log('Dữ liệu mẫu đã có, bỏ qua (dùng npm run db:reset để nạp lại)');
    return;
  }
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()) {
    await pool.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
    console.log(`✓ ${file}`);
  }
  const hash = await hashPassword(process.env.SEED_ADMIN_PASSWORD || 'MocLam@2026');
  for (const u of SAMPLE_USERS) {
    await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role_id, status)
       SELECT $1, $2, $3, $4, id, 'active' FROM roles WHERE code = $5`,
      [u.fullName, u.email, u.phone || null, hash, u.role],
    );
  }
  console.log(`✓ Tài khoản mẫu: ${SAMPLE_USERS.map((u) => u.email).join(', ')}`);
}

module.exports = seed;

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
