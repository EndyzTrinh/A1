const config = require('../../config');
const db = require('../../db');
const { HttpError } = require('../../utils/httpError');
const logger = require('../../utils/logger');

const MAX_PAGE_SIZE = 100;

/**
 * MB01-87: Ghi 1 dòng nhật ký thao tác quản trị (bảng audit_logs, PF04.3).
 * Lỗi ghi nhật ký chỉ được log lại, không làm hỏng thao tác chính đã thành công.
 */
async function record(req, { action, entity, entityId = null, before = null, after = null }) {
  try {
    await db.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, before, after, ip, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [req.user?.id ?? null, action, entity, entityId === null ? null : String(entityId),
        before === null ? null : JSON.stringify(before), after === null ? null : JSON.stringify(after),
        normalizeIp(req.ip), req.id ?? null],
    );
  } catch (err) {
    logger.error('audit_log_failed', { requestId: req.id, action, err });
  }
}

function normalizeIp(ip) {
  if (!ip) return null;
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

/** Danh sách nhật ký, mới nhất trước; lọc theo action, entity, entityId, actorId, khoảng ngày. */
async function list(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));
  const where = [];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (query.action) add('a.action = ?', String(query.action));
  if (query.entity) add('a.entity = ?', String(query.entity));
  if (query.entityId) add('a.entity_id = ?', String(query.entityId));
  if (query.actorId) {
    const id = Number.parseInt(query.actorId, 10);
    if (!Number.isInteger(id)) throw new HttpError(400, 'VALIDATION_ERROR', 'actorId không hợp lệ', { field: 'actorId' });
    add('a.actor_id = ?', id);
  }
  for (const [key, op] of [['from', '>='], ['to', '<']]) {
    if (!query[key]) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(query[key])) {
      throw new HttpError(400, 'VALIDATION_ERROR', `${key} phải có dạng YYYY-MM-DD`, { field: key });
    }
    // 0h giờ Việt Nam của ngày đó. Ép `?::date` sang timestamptz sẽ theo múi giờ máy chủ CSDL (thường là UTC).
    const day = key === 'to' ? '(?::date + 1)' : '?::date';
    add(`a.created_at ${op} (${day})::timestamp AT TIME ZONE '${config.timezone}'`, query[key]);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await db.query(`SELECT COUNT(*)::int AS n FROM audit_logs a ${whereSql}`, params)).rows[0].n;
  const { rows } = await db.query(
    `SELECT a.id, a.action, a.entity, a.entity_id AS "entityId", a.before, a.after,
            host(a.ip) AS ip, a.request_id AS "requestId", a.created_at AS "createdAt",
            a.actor_id AS "actorId", u.full_name AS "actorName", u.email AS "actorEmail"
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
       ${whereSql}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params,
  );
  return { data: rows, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

module.exports = { record, list };
