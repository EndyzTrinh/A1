const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../../config');
const db = require('../../db');
const logger = require('../../utils/logger');
const { HttpError, badRequest, conflict } = require('../../utils/httpError');
const { assertPasswordPolicy, hashPassword, createOneTimeToken, hashToken } = require('../../utils/password');
const { signAccessToken } = require('../../middlewares/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+84|0)\d{9,10}$/;

// Hash giả để so sánh khi email không tồn tại, tránh lộ email nào đã đăng ký qua thời gian phản hồi
const DUMMY_HASH = bcrypt.hashSync('khong-ton-tai-0', 10);

const invalidCredentials = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
const invalidRefresh = () => new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');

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

const normalizeEmail = (email) => String(email).trim().toLowerCase();

function toProfile(row, permissions) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    role: row.role,
    ...(permissions ? { permissions } : {}),
  };
}

/** Tạo cặp Access Token + Refresh Token. familyId rỗng nghĩa là phiên đăng nhập mới. */
async function issueSession(client, user, familyId) {
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  const family = familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + config.tokens.refreshDays * 24 * 3600 * 1000);
  const { rows } = await client.query(
    `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at) VALUES ($1, $2, $3, $4) RETURNING id`,
    [user.id, family, hashToken(refreshToken), expiresAt],
  );
  return {
    refreshTokenId: rows[0].id,
    body: {
      accessToken: signAccessToken({ id: user.id, role: user.role }, `${config.tokens.accessMinutes}m`),
      refreshToken,
      expiresIn: config.tokens.accessMinutes * 60,
      user: toProfile(user),
    },
  };
}

/** Đăng ký tài khoản Khách (FR01.01, BR01 email duy nhất, BR02 mật khẩu mạnh). */
async function register({ fullName, email, phone, password }) {
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 120) {
    throw badRequest('Họ tên từ 2 đến 120 ký tự', { field: 'fullName' });
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim()) || email.length > 255) {
    throw badRequest('Email không hợp lệ', { field: 'email' });
  }
  if (phone != null && phone !== '' && !PHONE_RE.test(String(phone).replace(/\s/g, ''))) {
    throw badRequest('Số điện thoại không hợp lệ', { field: 'phone' });
  }
  assertPasswordPolicy(password);
  const hash = await hashPassword(password);

  return inTransaction(async (client) => {
    let user;
    try {
      const { rows } = await client.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role_id, status)
         VALUES ($1, $2, $3, $4, (SELECT id FROM roles WHERE code = 'guest'), 'active')
         RETURNING id, email, full_name, phone`,
        [fullName.trim(), normalizeEmail(email), phone ? String(phone).replace(/\s/g, '') : null, hash],
      );
      user = { ...rows[0], role: 'guest' };
    } catch (err) {
      if (err.code === '23505') throw conflict('Email này đã được đăng ký', 'EMAIL_EXISTS');
      throw err;
    }
    return (await issueSession(client, user)).body;
  });
}

/** Đăng nhập bằng email và mật khẩu (FR01.02). Thông báo lỗi chung để không lộ email nào đã đăng ký. */
async function login({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw badRequest('Vui lòng nhập email và mật khẩu');
  }
  const { rows } = await db.query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.password_hash, u.status, r.code AS role
       FROM users u JOIN roles r ON r.id = u.role_id WHERE lower(u.email) = $1`,
    [normalizeEmail(email)],
  );
  const user = rows[0];
  const passwordOk = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !passwordOk) throw invalidCredentials();
  // Chỉ báo "bị khóa" khi mật khẩu đúng, để người lạ không dò được trạng thái tài khoản
  if (user.status === 'locked') {
    throw new HttpError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa, vui lòng liên hệ khách sạn');
  }
  if (user.status !== 'active') throw invalidCredentials();

  return inTransaction(async (client) => {
    await client.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
    return (await issueSession(client, user)).body;
  });
}

/** Đổi Refresh Token lấy cặp token mới (xoay vòng). Dùng lại token đã thu hồi thì thu hồi cả phiên. */
async function refresh({ refreshToken }) {
  if (typeof refreshToken !== 'string' || !refreshToken) throw invalidRefresh();
  const outcome = await inTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT t.id, t.family_id, t.expires_at, t.revoked_at,
              u.id AS uid, u.email, u.full_name, u.phone, u.status, r.code AS role
         FROM refresh_tokens t
         JOIN users u ON u.id = t.user_id JOIN roles r ON r.id = u.role_id
        WHERE t.token_hash = $1 FOR UPDATE OF t`,
      [hashToken(refreshToken)],
    );
    const row = rows[0];
    if (!row) return { error: invalidRefresh() };
    if (row.revoked_at) {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [row.family_id],
      );
      logger.warn('refresh_token_reuse', { userId: row.uid });
      return { error: invalidRefresh() };
    }
    if (row.expires_at <= new Date() || row.status !== 'active') return { error: invalidRefresh() };

    const user = { id: row.uid, email: row.email, full_name: row.full_name, phone: row.phone, role: row.role };
    const next = await issueSession(client, user, row.family_id);
    await client.query(
      'UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [row.id, next.refreshTokenId],
    );
    return { body: next.body };
  });
  if (outcome.error) throw outcome.error;
  return outcome.body;
}

/** Đăng xuất: thu hồi Refresh Token (idempotent, token lạ cũng trả thành công). */
async function logout({ refreshToken }) {
  if (typeof refreshToken === 'string' && refreshToken) {
    await db.query(
      `UPDATE refresh_tokens SET revoked_at = now()
        WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1) AND revoked_at IS NULL`,
      [hashToken(refreshToken)],
    );
  }
}

/**
 * Quên mật khẩu (FR01.03, BR04: link hiệu lực 30 phút, dùng một lần).
 * Luôn trả cùng một thông báo dù email có tồn tại hay không. Gửi email ở MB01-117;
 * tạm thời ghi link vào log khi không phải production. Trả { link } để test, router không đưa ra response.
 */
async function forgotPassword({ email }) {
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    throw badRequest('Email không hợp lệ', { field: 'email' });
  }
  const { rows } = await db.query(
    `SELECT id FROM users WHERE lower(email) = $1 AND status = 'active' AND password_hash IS NOT NULL`,
    [normalizeEmail(email)],
  );
  if (!rows[0]) return { link: null };
  const userId = rows[0].id;
  const { token, hash } = createOneTimeToken();
  await inTransaction(async (client) => {
    await client.query(
      `UPDATE user_tokens SET used_at = now() WHERE user_id = $1 AND type = 'reset_password' AND used_at IS NULL`, [userId],
    );
    await client.query(
      `INSERT INTO user_tokens (user_id, type, token_hash, expires_at) VALUES ($1, 'reset_password', $2, $3)`,
      [userId, hash, new Date(Date.now() + config.tokens.resetPasswordMinutes * 60 * 1000)],
    );
  });
  const link = `${config.appUrl}/quen-mat-khau?token=${encodeURIComponent(token)}`;
  if (config.env === 'production') logger.warn('reset_password_email_not_configured', { userId });
  else logger.info('reset_password_link', { userId, link });
  return { link };
}

/** Hồ sơ người dùng đang đăng nhập (kèm quyền). */
async function me(user) {
  const { rows } = await db.query('SELECT phone FROM users WHERE id = $1', [user.id]);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: rows[0]?.phone || null,
    role: user.role,
    permissions: user.permissions,
  };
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

/** Đặt mật khẩu mới từ link đặt lại (BR04). Thu hồi mọi phiên đăng nhập cũ của tài khoản. */
async function resetPassword({ token, password }) {
  assertPasswordPolicy(password);
  const hash = await hashPassword(password);
  return inTransaction(async (client) => {
    const userId = await consumeToken(client, token, 'reset_password');
    await client.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, hash]);
    await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    return { userId };
  });
}

module.exports = { register, login, refresh, logout, forgotPassword, me, acceptInvite, resetPassword };
