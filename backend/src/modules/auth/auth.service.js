const db = require('../../db');
const { HttpError, badRequest } = require('../../utils/httpError');
const { assertPasswordPolicy, hashPassword, hashToken } = require('../../utils/password');

/** Đọc và khóa token một lần; báo lỗi nếu sai, đã dùng hoặc hết hạn. */
async function consumeToken(client, token, type) {
  if (typeof token !== 'string' || !token) throw badRequest('Thiếu token', { field: 'token' });
  const { rows } = await client.query(
    `SELECT id, user_id, expires_at, used_at FROM user_tokens
      WHERE token_hash = $1 AND type = $2 FOR UPDATE`,
    [hashToken(token), type],
  );
  const row = rows[0];
  if (!row || row.used_at || row.expires_at <= new Date()) {
    throw new HttpError(410, 'TOKEN_INVALID', 'Liên kết không hợp lệ hoặc đã hết hạn');
  }
  await client.query('UPDATE user_tokens SET used_at = now() WHERE id = $1', [row.id]);
  return row.user_id;
}

async function inTransaction(fn) {
  const client = await db.pool.connect();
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

/** Nhân viên nhận lời mời: đặt mật khẩu và kích hoạt tài khoản. */
async function acceptInvite({ token, password, phone }) {
  assertPasswordPolicy(password);
  const hash = await hashPassword(password);
  return inTransaction(async (client) => {
    const userId = await consumeToken(client, token, 'invite');
    await client.query(
      `UPDATE users SET password_hash = $2, status = 'active', phone = COALESCE($3, phone), updated_at = now()
        WHERE id = $1 AND status = 'invited'`,
      [userId, hash, phone || null],
    );
    return { userId };
  });
}

/** Đặt mật khẩu mới từ link đặt lại (BR04). Dùng chung cho Quên mật khẩu (MB01-83). */
async function resetPassword({ token, password }) {
  assertPasswordPolicy(password);
  const hash = await hashPassword(password);
  return inTransaction(async (client) => {
    const userId = await consumeToken(client, token, 'reset_password');
    await client.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, hash]);
    return { userId };
  });
}

module.exports = { acceptInvite, resetPassword };
