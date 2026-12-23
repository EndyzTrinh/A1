const { evaluatePromotion, normalizeCode, promoInvalid } = require('../../utils/promotions');
const { badRequest } = require('../../utils/httpError');

// MB01-115: đọc, gắn, trừ và hoàn lượt mã ưu đãi. Mọi hàm nhận client để chạy chung giao dịch với giỏ / đơn.
// Vòng đời booking_promotions: applied (đang áp ở giỏ, chưa trừ lượt) → consumed (đơn đã xác nhận) → released (hủy, hết hạn).

const CODE_RE = /^[A-Z0-9]{4,20}$/;

/** Mã khách nhập; chuỗi sai dạng coi như mã không tồn tại, không phải lỗi dữ liệu. */
function parseCode(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw badRequest('Cần nhập mã ưu đãi', { field: 'code' });
  const code = normalizeCode(raw);
  if (!CODE_RE.test(code)) throw promoInvalid();
  return code;
}

async function findByCode(client, code) {
  const { rows } = await client.query('SELECT * FROM promotions WHERE code = $1', [code]);
  return rows[0] ?? null;
}

/** R10: lượt khách đã dùng, đếm theo tài khoản hoặc email. Chưa biết khách là ai (giỏ vãng lai) thì chưa đếm được. */
async function countCustomerUses(client, promotionId, { userId = null, email = null }) {
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS n FROM booking_promotions
      WHERE promotion_id = $1 AND status = 'consumed' AND (user_id = $2 OR lower(email) = lower($3))`,
    [promotionId, userId, email],
  );
  return rows[0].n;
}

/** Số tiền giảm nếu mã dùng được cho giỏ; không thì ném lỗi 422. */
async function evaluate(client, promo, cart, customer) {
  const customerUses = promo ? await countCustomerUses(client, promo.id, customer) : 0;
  return evaluatePromotion(promo, cart, { customerUses });
}

/** Gắn mã vào giỏ, hoặc thay mã / cập nhật số tiền giảm. */
async function attach(client, cartId, promo, discount) {
  await client.query(
    `INSERT INTO booking_promotions (booking_id, promotion_id, discount_amount) VALUES ($1, $2, $3)
     ON CONFLICT (booking_id) DO UPDATE SET promotion_id = $2, discount_amount = $3, applied_at = now()`,
    [cartId, promo.id, discount],
  );
  await client.query('UPDATE bookings SET promo_code = $2, discount_amount = $3 WHERE id = $1', [cartId, promo.code, discount]);
}

async function detach(client, cartId) {
  await client.query('DELETE FROM booking_promotions WHERE booking_id = $1', [cartId]);
  await client.query('UPDATE bookings SET promo_code = NULL, discount_amount = 0 WHERE id = $1', [cartId]);
}

/** Khóa mã đang gắn với giỏ để hai đơn không cùng lấy lượt cuối. */
async function lockAttached(client, cartId) {
  const { rows } = await client.query(
    `SELECT p.* FROM promotions p JOIN booking_promotions bp ON bp.promotion_id = p.id
      WHERE bp.booking_id = $1 FOR UPDATE OF p`,
    [cartId],
  );
  return rows[0] ?? null;
}

/** Ghi khách của đơn để đếm lượt theo khách (R10). */
async function setCustomer(client, bookingId, { userId, email }) {
  await client.query('UPDATE booking_promotions SET user_id = $2, email = $3 WHERE booking_id = $1', [bookingId, userId, email]);
}

/**
 * R9: trừ lượt khi đơn chuyển Đã xác nhận (trả tại khách sạn, hoặc IPN thành công – MB01-113, MB01-114).
 * Gọi lại lần hai không trừ thêm. Không kiểm tra lại số lượt: khách đã trả tiền theo giá đã giảm.
 */
async function consume(client, bookingId) {
  await client.query(
    `WITH used AS (
       UPDATE booking_promotions SET status = 'consumed', consumed_at = now()
        WHERE booking_id = $1 AND status = 'applied' RETURNING promotion_id
     )
     UPDATE promotions SET used_count = used_count + 1, updated_at = now() WHERE id IN (SELECT promotion_id FROM used)`,
    [bookingId],
  );
}

/** R9: đơn hoặc giỏ bị hủy thì bỏ mã; nếu đã trừ lượt thì hoàn lại. */
async function release(client, bookingId) {
  const { rows } = await client.query("SELECT * FROM booking_promotions WHERE booking_id = $1 AND status <> 'released' FOR UPDATE", [bookingId]);
  if (!rows[0]) return;
  await client.query("UPDATE booking_promotions SET status = 'released', released_at = now() WHERE id = $1", [rows[0].id]);
  if (rows[0].status === 'consumed') {
    await client.query('UPDATE promotions SET used_count = GREATEST(used_count - 1, 0), updated_at = now() WHERE id = $1', [rows[0].promotion_id]);
  }
}

module.exports = { parseCode, findByCode, evaluate, attach, detach, lockAttached, setCustomer, consume, release };
