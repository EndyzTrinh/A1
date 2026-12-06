const config = require('../../config');
const db = require('../../db');
const { HttpError, badRequest, notFound, conflict } = require('../../utils/httpError');
const { createOneTimeToken } = require('../../utils/password');

const STAFF_ROLES = ['receptionist', 'admin'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const USER_SELECT = `
  SELECT u.id, u.full_name AS "fullName", u.email, u.phone, r.code AS role, r.name AS "roleName",
         u.status, u.last_login_at AS "lastLoginAt", u.created_at AS "createdAt"
    FROM users u JOIN roles r ON r.id = u.role_id`;

async function getUser(id) {
  const { rows } = await db.query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  if (!rows[0]) throw notFound('Không tìm thấy người dùng');
  return rows[0];
}

function parseId(value) {
  if (!/^\d+$/.test(String(value))) throw badRequest('Mã người dùng không hợp lệ', { field: 'id' });
  return Number(value);
}

async function roleId(code) {
  const { rows } = await db.query('SELECT id FROM roles WHERE code = $1', [code]);
  return rows[0]?.id;
}

/** Bảng người dùng A10: tìm theo tên/email/SĐT, lọc vai trò, trạng thái, phân trang. */
async function listUsers(query) {
  const where = [];
  const params = [];
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (query.q) {
    const term = p(`%${String(query.q).trim().toLowerCase()}%`);
    where.push(`(lower(u.full_name) LIKE ${term} OR lower(u.email) LIKE ${term} OR u.phone LIKE ${term})`);
  }
  if (query.role) where.push(`r.code = ${p(String(query.role))}`);
  if (query.status) where.push(`u.status = ${p(String(query.status))}`);
  if (query.staffOnly === 'true') where.push('r.is_staff = TRUE');

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [list, count] = await Promise.all([
    db.query(
      `${USER_SELECT} ${whereSql} ORDER BY u.created_at DESC, u.id DESC
       LIMIT ${p(pageSize)} OFFSET ${p((page - 1) * pageSize)}`,
      params,
    ),
    db.query(`SELECT COUNT(*)::int AS total FROM users u JOIN roles r ON r.id = u.role_id ${whereSql}`,
      params.slice(0, params.length - 2)),
  ]);
  const { total } = count.rows[0];
  return { data: list.rows, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

async function issueToken(client, userId, type, ttlMs, createdBy) {
  // Vô hiệu token cùng loại còn hiệu lực trước đó, chỉ link mới nhất dùng được
  await client.query(
    `UPDATE user_tokens SET used_at = now() WHERE user_id = $1 AND type = $2 AND used_at IS NULL`,
    [userId, type],
  );
  const { token, hash } = createOneTimeToken();
  const expiresAt = new Date(Date.now() + ttlMs);
  await client.query(
    `INSERT INTO user_tokens (user_id, type, token_hash, expires_at, created_by) VALUES ($1, $2, $3, $4, $5)`,
    [userId, type, hash, expiresAt, createdBy],
  );
  return { token, expiresAt };
}

function linkFor(path, token) {
  return `${config.appUrl}${path}?token=${encodeURIComponent(token)}`;
}

/**
 * Mời nhân viên qua email (FR01.07, BR05): tạo tài khoản trạng thái "invited"
 * và token lời mời. Gửi email ở MB01-117; tạm thời trả link trong môi trường dev.
 */
async function inviteStaff({ email, fullName, role }, actor) {
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    throw badRequest('Email không hợp lệ', { field: 'email' });
  }
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 120) {
    throw badRequest('Họ tên từ 2 đến 120 ký tự', { field: 'fullName' });
  }
  if (!STAFF_ROLES.includes(role)) {
    throw badRequest('Chỉ mời được vai trò Lễ tân hoặc Quản trị viên', { field: 'role', allowed: STAFF_ROLES });
  }
  const normalized = email.trim().toLowerCase();

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id, status FROM users WHERE lower(email) = $1 FOR UPDATE', [normalized]);
    let userId;
    if (existing.rows[0]) {
      if (existing.rows[0].status !== 'invited') {
        throw conflict('Email đã gắn với một tài khoản khác', 'EMAIL_EXISTS'); // BR01
      }
      userId = existing.rows[0].id; // gửi lại lời mời
      await client.query('UPDATE users SET full_name = $2, role_id = $3, updated_at = now() WHERE id = $1',
        [userId, fullName.trim(), await roleId(role)]);
    } else {
      const inserted = await client.query(
        `INSERT INTO users (full_name, email, role_id, status, invited_by)
         VALUES ($1, $2, $3, 'invited', $4) RETURNING id`,
        [fullName.trim(), normalized, await roleId(role), actor.id],
      );
      userId = inserted.rows[0].id;
    }
    const { token, expiresAt } = await issueToken(client, userId, 'invite', config.tokens.inviteHours * 3600e3, actor.id);
    await client.query('COMMIT');
    const result = { user: await getUser(userId), inviteExpiresAt: expiresAt };
    if (config.env !== 'production') result.inviteUrl = linkFor('/admin/kich-hoat', token);
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Đổi vai trò giữa Lễ tân và Quản trị viên. */
async function changeRole(id, role, actor) {
  if (!STAFF_ROLES.includes(role)) {
    throw badRequest('Vai trò chỉ nhận receptionist hoặc admin', { field: 'role', allowed: STAFF_ROLES });
  }
  if (id === actor.id) throw conflict('Không thể tự đổi vai trò của chính mình', 'SELF_CHANGE');
  const user = await getUser(id);
  if (!STAFF_ROLES.includes(user.role)) {
    // BR05: tài khoản nhân viên chỉ tạo qua lời mời, không nâng quyền tài khoản Khách
    throw new HttpError(422, 'NOT_STAFF', 'Tài khoản Khách không đổi được sang vai trò nhân viên, hãy dùng lời mời');
  }
  await db.query('UPDATE users SET role_id = $2, updated_at = now() WHERE id = $1', [id, await roleId(role)]);
  return getUser(id);
}

/** Khóa / mở khóa tài khoản. Khóa có hiệu lực ngay ở mọi request sau. */
async function changeStatus(id, status, actor) {
  if (!['active', 'locked'].includes(status)) {
    throw badRequest('Trạng thái chỉ nhận active hoặc locked', { field: 'status' });
  }
  if (id === actor.id) throw conflict('Không thể tự khóa tài khoản của chính mình', 'SELF_CHANGE');
  const user = await getUser(id);
  if (user.status === 'invited') {
    throw new HttpError(422, 'INVITE_PENDING', 'Tài khoản chưa kích hoạt lời mời');
  }
  await db.query('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
  return getUser(id);
}

/** Quản trị viên tạo link đặt lại mật khẩu (BR04: hiệu lực 30 phút, dùng một lần). */
async function adminResetPassword(id, actor) {
  const user = await getUser(id);
  if (user.status === 'invited') {
    throw new HttpError(422, 'INVITE_PENDING', 'Tài khoản chưa kích hoạt, hãy gửi lại lời mời');
  }
  const client = await db.pool.connect();
  try {
    const { token, expiresAt } = await issueToken(
      client, id, 'reset_password', config.tokens.resetPasswordMinutes * 60e3, actor.id,
    );
    const result = { userId: id, resetExpiresAt: expiresAt };
    if (config.env !== 'production') result.resetUrl = linkFor('/dat-lai-mat-khau', token);
    return result;
  } finally {
    client.release();
  }
}

/** Ma trận quyền chức năng × vai trò (A10; Lễ tân chỉ xem). */
async function permissionMatrix() {
  const [roles, perms, links] = await Promise.all([
    db.query('SELECT id, code, name FROM roles ORDER BY id'),
    db.query('SELECT id, code, name, module FROM permissions ORDER BY sort_order, id'),
    db.query('SELECT role_id, permission_id FROM role_permissions'),
  ]);
  const granted = new Set(links.rows.map((l) => `${l.role_id}:${l.permission_id}`));
  return {
    roles: roles.rows.map(({ code, name }) => ({ code, name })),
    permissions: perms.rows.map((p) => ({
      code: p.code,
      name: p.name,
      module: p.module,
      roles: Object.fromEntries(roles.rows.map((r) => [r.code, granted.has(`${r.id}:${p.id}`)])),
    })),
  };
}

module.exports = {
  listUsers, getUser, parseId, inviteStaff, changeRole, changeStatus, adminResetPassword, permissionMatrix,
};
