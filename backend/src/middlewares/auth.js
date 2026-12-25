const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { HttpError } = require('../utils/httpError');

/**
 * Xác thực Access Token (JWT, header Authorization: Bearer <token>).
 * Token do API đăng nhập (MB01-83) cấp với payload { sub: userId, role }.
 * Mỗi request đọc lại trạng thái và quyền từ CSDL, nên tài khoản bị khóa
 * hoặc đổi vai trò có hiệu lực ngay, không chờ token hết hạn.
 */
async function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập'));
  }
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return next(new HttpError(401, 'INVALID_TOKEN', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'));
  }
  const { rows } = await db.query(
    `SELECT u.id, u.email, u.full_name, u.status, r.code AS role,
            COALESCE(array_agg(p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
      WHERE u.id = $1
      GROUP BY u.id, r.code`,
    [Number(payload.sub)],
  );
  const user = rows[0];
  if (!user || user.status !== 'active') {
    return next(new HttpError(401, 'ACCOUNT_INACTIVE', 'Tài khoản không tồn tại hoặc đã bị khóa'));
  }
  req.user = { id: user.id, email: user.email, fullName: user.full_name, role: user.role, permissions: user.permissions };
  return next();
}

/**
 * Xác thực tùy chọn (MB01-100): có header Authorization thì kiểm tra như authenticate,
 * không có thì cho qua với req.user = undefined (khách vãng lai dùng X-Cart-Token).
 */
function optionalAuthenticate(req, res, next) {
  if (!req.get('authorization')) return next();
  return authenticate(req, res, next);
}

/** RBAC theo quyền trong bảng role_permissions; thiếu quyền trả 403 (PF02.3). */
function requirePermission(...codes) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập'));
    const ok = codes.some((c) => req.user.permissions.includes(c));
    return ok ? next() : next(new HttpError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'));
  };
}

function signAccessToken(user, expiresIn = '15m') {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, { algorithm: 'HS256', expiresIn });
}

module.exports = { authenticate, optionalAuthenticate, requirePermission, signAccessToken };
