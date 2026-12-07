// In Access Token 8 giờ cho một tài khoản mẫu, để thử trang quản trị (A10)
// trong khi chưa có API đăng nhập (MB01-83). Chỉ chạy ở máy dev.
// Cách dùng: npm run dev:token -- admin@moclam.local
const config = require('../src/config');
const db = require('../src/db');
const { signAccessToken } = require('../src/middlewares/auth');

async function main() {
  if (config.env === 'production') throw new Error('Không cấp token thử trên production');
  const email = process.argv[2] || 'admin@moclam.local';
  const { rows } = await db.query(
    `SELECT u.id, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id
      WHERE lower(u.email) = lower($1) AND u.status = 'active'`, [email],
  );
  if (!rows[0]) throw new Error(`Không có tài khoản đang hoạt động: ${email}`);
  console.log(signAccessToken(rows[0], '8h'));
}

main()
  .then(() => db.pool.end())
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
