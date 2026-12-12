const crypto = require('crypto');
const config = require('../../config');
const db = require('../../db');
const repo = require('./bookings.repository');
const { todayIn } = require('../../utils/dates');
const { badRequest, notFound, conflict } = require('../../utils/httpError');

/**
 * Mã bí mật chứng minh người gọi là người đã giữ phòng (khách vãng lai không đăng nhập).
 * Là HMAC của mã đơn nên không cần lưu; cố ý không dùng JWT để không lẫn với Access Token.
 */
const holdToken = (code) => crypto.createHmac('sha256', config.jwtSecret).update(`booking-hold:${code}`).digest('hex');

/** Chia khách vào các phòng: mỗi phòng một người lớn, phần còn lại điền theo sức chứa (BR07). */
function assignGuests(rooms, adults, children) {
  const out = rooms.map((r) => ({ ...r, adults: 1, children: 0 }));
  let left = adults - out.length;
  for (const r of out) {
    const take = Math.min(left, r.maxAdults - r.adults);
    r.adults += take;
    left -= take;
  }
  let kids = children;
  for (const r of out) {
    const take = Math.max(0, Math.min(kids, r.maxAdults + r.maxChildren - r.adults));
    r.children = take;
    kids -= take;
  }
  if (left > 0 || kids > 0) throw badRequest('Số khách vượt sức chứa các phòng đã chọn', { field: 'adults' });
  return out;
}

async function inTransaction(work) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** MB01-101: giữ phòng 10 phút (BR09). Được hết hoặc không giữ phòng nào. */
async function createHold({ stay, adults, children, rooms }, userId = null, now = new Date()) {
  const today = todayIn(config.timezone, now);
  const ddmm = `${today.slice(8, 10)}${today.slice(5, 7)}`;

  return inTransaction(async (client) => {
    const found = await repo.findRoomTypesBySlug(
      client,
      rooms.map((r) => r.roomType),
    );
    if (found.length !== rooms.length) throw notFound('Không tìm thấy hạng phòng');
    const wanted = rooms.map((r) => ({ ...found.find((t) => t.slug === r.roomType), quantity: r.quantity })).sort((a, b) => a.id - b.id);

    const units = wanted.flatMap((t) =>
      Array.from({ length: t.quantity }, () => ({ roomTypeId: t.id, maxAdults: t.max_adults, maxChildren: t.max_children })),
    );
    const assigned = assignGuests(units, adults, children);

    const free = [];
    for (const t of wanted) {
      await repo.lockRoomType(client, t.id);
      const ids = await repo.findFreeRoomIds(client, stay, t.id, t.quantity);
      if (ids.length < t.quantity) {
        throw conflict(`Hạng ${t.name} không còn đủ phòng cho ngày đã chọn`, 'ROOMS_UNAVAILABLE');
      }
      free.push(...ids);
    }

    const minutes = await repo.holdMinutes(client);
    const booking = await repo.insertHoldingBooking(client, { userId, stay, adults, children, minutes, ddmm });
    for (const [i, unit] of assigned.entries()) {
      await repo.insertRoom(client, booking, stay, { ...unit, roomId: free[i] });
    }

    return {
      code: booking.code,
      holdToken: holdToken(booking.code),
      expiresAt: booking.hold_expires_at,
      holdMinutes: minutes,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      nights: stay.nights,
      rooms: wanted.map((t) => ({ roomType: t.slug, name: t.name, quantity: t.quantity })),
    };
  });
}

const releaseExpired = () => repo.expireOverdue(db);

function isHoldToken(code, token) {
  const expected = Buffer.from(holdToken(code));
  const given = Buffer.from(String(token ?? ''));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** MB01-102: khách bỏ giữ phòng. Gọi lại trên đơn đã hủy hoặc hết hạn thì không làm gì. */
async function releaseHold(code, token) {
  // Sai token trả 404 như mã đơn không tồn tại, để không dò được mã đơn của người khác
  const missing = () => notFound('Không tìm thấy phiên giữ phòng');
  if (!isHoldToken(code, token)) throw missing();
  await inTransaction(async (client) => {
    const booking = await repo.findBookingForUpdate(client, code);
    if (!booking) throw missing();
    if (['cancelled', 'expired'].includes(booking.status)) return;
    if (!['holding', 'pending_payment'].includes(booking.status) || booking.payment_status !== 'unpaid') {
      throw conflict('Đơn đã xác nhận hoặc đã thanh toán, không hủy được ở bước giữ phòng', 'BOOKING_NOT_RELEASABLE');
    }
    await repo.cancelBooking(client, booking.id, 'Khách hủy giữ phòng');
  });
}

module.exports = { createHold, releaseHold, releaseExpired, holdToken };
