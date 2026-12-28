const crypto = require('crypto');
const { ipKeyGenerator } = require('express-rate-limit');
const config = require('../../config');
const db = require('../../db');
const pricingRepo = require('../pricing/pricing.repository');
const pricing = require('../pricing/pricing.service');
const { pickAvailableRooms } = require('../availability/availability.repository');
const promotions = require('../promotions/promotions.service');
const { addonLimit } = require('../../utils/pricing');
const { HttpError, notFound } = require('../../utils/httpError');
const { unprocessable } = require('../pricing/pricing.validators');

// MB01-100: API Giỏ đặt phòng (UC10, FR03.03 – FR04.05, Danh sách API 31 – 36, 40).
// Giỏ là một booking ở trạng thái holding; mỗi phòng là một booking_details gắn một phòng vật lý
// được giữ bằng room_locks (lock_type = 'hold') đến hold_expires_at = lúc tạo + HOLD_MINUTES (BR09).
// Thêm phòng không gia hạn thời gian giữ. Giá từng đêm được chốt vào booking_details.nightly_prices
// khi phòng được thêm vào giỏ; tổng tiền tính lại sau mỗi thay đổi (FR04.05).
// Chuyển giỏ thành đơn chờ thanh toán là MB01-105; job nhả giỏ hết hạn là MB01-102.

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const holdExpired = () => new HttpError(409, 'HOLD_EXPIRED', 'Hết thời gian giữ phòng, vui lòng chọn lại');
const cartClosed = () => new HttpError(409, 'CART_CLOSED', 'Giỏ đã chuyển thành đơn hoặc đã hủy');

function roomUnavailable(line, available) {
  return new HttpError(409, 'ROOM_UNAVAILABLE', `${line.roomType.name_vi} không còn đủ phòng cho ngày đã chọn`, {
    roomTypeSlug: line.roomType.slug,
    available,
  });
}

// ---------- Đọc giỏ ----------

async function fetchCart(id, client = db) {
  const { rows } = await client.query('SELECT * FROM bookings WHERE id = $1', [id]);
  const cart = rows[0];
  if (!cart) return null;
  const [details, addons, promos] = await Promise.all([
    client.query(
      `SELECT d.*, t.slug, t.name_vi AS room_type_name, t.max_adults, t.max_children,
              p.code AS plan_code, p.name_vi AS plan_name, p.name_en AS plan_name_en, p.description AS plan_description,
              p.adjust_type, p.adjust_value, p.refundable, p.free_cancel_hours, p.includes_breakfast, p.allow_pay_at_hotel
         FROM booking_details d
         JOIN room_types t ON t.id = d.room_type_id
         LEFT JOIN rate_plans p ON p.id = d.rate_plan_id
        WHERE d.booking_id = $1
        ORDER BY d.id`,
      [id],
    ),
    client.query(
      `SELECT ba.*, a.code, a.name_vi, a.unit, a.price_on_request, a.requires_confirmation
         FROM booking_addons ba JOIN addons a ON a.id = ba.addon_id
        WHERE ba.booking_id = $1
        ORDER BY a.sort_order, a.id`,
      [id],
    ),
    client.query(
      `SELECT p.id, p.code, p.title_vi, p.discount_type, p.gift_description
         FROM booking_promotions bp JOIN promotions p ON p.id = bp.promotion_id
        WHERE bp.booking_id = $1`,
      [id],
    ),
  ]);
  return { ...cart, details: details.rows, addons: addons.rows, promotion: promos.rows[0] ?? null };
}

/** Quyền xem/sửa giỏ: đúng X-Cart-Token, hoặc chủ giỏ đã đăng nhập. Sai thì trả 404 để không lộ giỏ người khác. */
function assertAccess(cart, { cartToken, user }) {
  const byToken = cartToken && cart.cart_token_hash && hashToken(cartToken) === cart.cart_token_hash;
  const byOwner = user && cart.user_id && user.id === cart.user_id;
  if (!byToken && !byOwner) throw notFound('Không tìm thấy giỏ đặt phòng');
}

function assertOpen(cart, now = new Date()) {
  if (cart.status === 'expired') throw holdExpired();
  if (cart.status !== 'holding') throw cartClosed();
  if (!cart.hold_expires_at || new Date(cart.hold_expires_at) <= now) throw holdExpired();
}

async function loadCart(id, access, client = db, { forUpdate = false } = {}) {
  if (forUpdate) await client.query('SELECT 1 FROM bookings WHERE id = $1 FOR UPDATE', [id]);
  const cart = await fetchCart(id, client);
  // Đơn không tạo từ giỏ (lễ tân đặt hộ) không có token, chủ tài khoản vẫn xem và hủy được
  if (!cart) throw notFound('Không tìm thấy giỏ đặt phòng');
  assertAccess(cart, access);
  return cart;
}

function toDto(cart, settings, now = new Date()) {
  const rooms = cart.details.map((d) => ({
    detailId: d.id,
    roomType: { id: d.room_type_id, slug: d.slug, name: d.room_type_name },
    ratePlan: {
      code: d.plan_code,
      name: d.plan_name,
      refundable: d.refundable,
      freeCancelHours: d.free_cancel_hours,
      includesBreakfast: d.includes_breakfast,
      allowPayAtHotel: d.allow_pay_at_hotel,
    },
    adults: d.adults,
    children: d.children,
    nights: cart.nights,
    nightly: d.nightly_prices || [],
    subtotal: d.subtotal,
    pricePerNight: d.price_per_night,
  }));
  const addons = cart.addons.map((a) => ({
    code: a.code,
    name: a.name_vi,
    unit: a.unit,
    quantity: a.quantity,
    unitPrice: a.unit_price,
    total: a.total_price,
    priceOnRequest: a.price_on_request,
    requiresConfirmation: a.requires_confirmation,
    status: a.status,
  }));
  const expiresAt = cart.hold_expires_at ? new Date(cart.hold_expires_at) : null;
  return {
    cartId: cart.id,
    status: cart.status,
    source: cart.source,
    checkIn: cart.check_in,
    checkOut: cart.check_out,
    nights: cart.nights,
    holdExpiresAt: expiresAt ? expiresAt.toISOString() : null,
    secondsLeft: expiresAt ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : 0,
    rooms,
    addons,
    // Đơn được trả tại khách sạn khi mọi phòng dùng gói cho phép (BR15)
    allowPayAtHotel: rooms.length > 0 && rooms.every((r) => r.ratePlan.allowPayAtHotel),
    promotion: cart.promotion && {
      code: cart.promotion.code,
      title: cart.promotion.title_vi,
      discountType: cart.promotion.discount_type,
      gift: cart.promotion.gift_description,
      discount: cart.discount_amount,
    },
    pricing: {
      roomSubtotal: cart.room_subtotal,
      addonsSubtotal: cart.addons_subtotal,
      subtotal: cart.room_subtotal + cart.addons_subtotal,
      discount: cart.discount_amount,
      serviceFeePct: Number(cart.service_fee_pct),
      serviceFee: cart.service_fee,
      vatPct: Number(cart.vat_pct),
      vat: cart.vat_amount,
      total: cart.total_amount,
      currency: 'VND',
    },
    maxRooms: settings.MAX_ROOMS_PER_BOOKING,
  };
}

// ---------- Ghi giỏ ----------

/** Giữ phòng vật lý cho các dòng phòng; hạng phòng xử lý theo thứ tự id để hai giao dịch không khóa chéo nhau. */
async function holdRooms(client, cart, lines) {
  const byType = new Map();
  for (const line of lines) {
    if (!byType.has(line.roomType.id)) byType.set(line.roomType.id, []);
    byType.get(line.roomType.id).push(line);
  }
  for (const typeId of [...byType.keys()].sort((a, b) => a - b)) {
    const group = byType.get(typeId);
    const roomIds = await pickAvailableRooms(client, typeId, cart.check_in, cart.check_out, group.length);
    if (roomIds.length < group.length) throw roomUnavailable(group[0], roomIds.length);
    group.forEach((line, i) => {
      line.roomId = roomIds[i];
    });
  }
  for (const line of lines) {
    const nightly = line.nightly.map((n) => ({ date: n.date, season: n.season, isWeekend: n.isWeekend, price: n.price }));
    await client.query(
      `INSERT INTO booking_details (booking_id, room_type_id, room_id, rate_plan_id, adults, children,
                                    price_per_night, subtotal, nightly_prices)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [cart.id, line.roomType.id, line.roomId, line.plan.id, line.adults, line.children, line.pricePerNight, line.subtotal, JSON.stringify(nightly)],
    );
    await client.query(
      `INSERT INTO room_locks (room_id, start_date, end_date, lock_type, expires_at, booking_id, reason, created_by)
       VALUES ($1, $2, $3, 'hold', $4, $5, 'Giỏ đặt phòng', $6)`,
      [line.roomId, cart.check_in, cart.check_out, cart.hold_expires_at, cart.id, cart.user_id],
    );
  }
}

/** Ghi lại danh sách dịch vụ thêm của giỏ. */
async function replaceAddons(client, cartId, addonLines) {
  await client.query('DELETE FROM booking_addons WHERE booking_id = $1', [cartId]);
  for (const line of addonLines) {
    await client.query(
      `INSERT INTO booking_addons (booking_id, addon_id, quantity, unit_price, total_price, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [cartId, line.addon.id, line.quantity, line.unitPrice, line.total, line.addon.requires_confirmation ? 'pending_confirmation' : 'confirmed'],
    );
  }
}

/** Tính lại tổng tiền từ giá đã chốt của từng phòng và add-on (FR04.05, BR13). */
async function recalc(client, cartId, settings, customer) {
  let cart = await fetchCart(cartId, client);
  let promotionRemoved = null;
  if (cart.promotion) {
    promotionRemoved = await refreshPromotion(client, cart, customer);
    cart = await fetchCart(cartId, client);
  }
  const summary = pricing.summarize(
    cart.details.map((d) => ({ subtotal: d.subtotal })),
    cart.addons.map((a) => ({ total: a.total_price })),
    settings,
    cart.discount_amount,
  );
  await client.query(
    `UPDATE bookings
        SET room_subtotal = $2, addons_subtotal = $3, discount_amount = $4, service_fee_pct = $5, service_fee = $6,
            vat_pct = $7, vat_amount = $8, total_amount = $9,
            rate_plan_id = (SELECT rate_plan_id FROM booking_details WHERE booking_id = $1 ORDER BY id LIMIT 1),
            updated_at = now()
      WHERE id = $1`,
    [cartId, summary.roomSubtotal, summary.addonsSubtotal, summary.discount, summary.serviceFeePct, summary.serviceFee,
      summary.vatPct, summary.vat, summary.total],
  );
  return { ...(await fetchCart(cartId, client)), promotionRemoved };
}

/** Khách của giỏ để đếm lượt dùng mã (R10): chủ giỏ, hoặc người đang đăng nhập. */
const customerOf = (cart, { user }) => ({ userId: cart.user_id ?? user?.id ?? null, email: user?.email ?? null });

/**
 * MB01-115: giỏ đổi phòng, gói giá hoặc dịch vụ thì tính lại số tiền giảm. Mã không còn đủ điều kiện thì gỡ,
 * trả { code, reason, message } để giao diện báo cho khách.
 */
async function refreshPromotion(client, cart, customer) {
  const promo = await promotions.findByCode(client, cart.promotion.code);
  try {
    await promotions.attach(client, cart.id, promo, await promotions.evaluate(client, promo, cart, customer));
    return null;
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    await promotions.detach(client, cart.id);
    return { code: promo.code, reason: err.code, message: err.message };
  }
}

/** Kiểm tra lại số lượng add-on khi số phòng đổi (ăn sáng thêm giới hạn theo phòng): giảm về mức tối đa. */
async function clampAddons(client, cart, roomCount) {
  for (const a of cart.addons) {
    const { rows } = await client.query('SELECT * FROM addons WHERE id = $1', [a.addon_id]);
    const limit = addonLimit(rows[0], roomCount);
    if (limit !== null && a.quantity > limit) {
      const unitMultiplier = a.quantity ? a.total_price / a.quantity : 0;
      await client.query('UPDATE booking_addons SET quantity = $2, total_price = $3 WHERE id = $1', [a.id, limit, Math.round(unitMultiplier * limit)]);
    }
  }
}

/**
 * Khách vãng lai không có tài khoản nên nhận diện bằng IP (IPv6 gộp theo dải mạng như Rate Limiter), lưu dạng HMAC.
 * Khách dùng chung một IP (cùng Wi-Fi) tính là một khách. Sau Nginx phải đặt TRUST_PROXY, nếu không mọi khách chung một IP.
 */
const guestKeyOf = (ip) => crypto.createHmac('sha256', config.jwtSecret).update(ipKeyGenerator(String(ip).replace(/^::ffff:/, ''))).digest('hex');

/**
 * MB01-106: một khách giữ tối đa MAX_CARTS_PER_GUEST giỏ cùng lúc. Đếm cả đơn chờ thanh toán còn hạn giữ, vì đơn đó
 * vẫn chiếm phòng. Khóa tư vấn theo khách để nhiều yêu cầu gửi cùng lúc phải xếp hàng, không cùng lọt qua bước đếm.
 */
async function assertCartLimit(client, { userId, guestKey }, limit) {
  await client.query('SELECT pg_advisory_xact_lock(1004, hashtext($1))', [userId ? `user:${userId}` : guestKey]);
  const { rows } = await client.query(
    `SELECT CEIL(EXTRACT(EPOCH FROM hold_expires_at - now()))::int AS seconds
       FROM bookings
      WHERE ${userId ? 'user_id' : 'guest_key'} = $1
        AND status IN ('holding', 'pending_payment') AND hold_expires_at > now()
      ORDER BY hold_expires_at DESC`,
    [userId ?? guestKey],
  );
  if (rows.length < limit) return;
  const retryAfterSeconds = rows[limit - 1].seconds; // lúc số giỏ còn hạn giảm xuống dưới mức tối đa
  throw unprocessable(
    'MAX_CARTS',
    `Bạn đang giữ ${rows.length} giỏ đặt phòng, tối đa ${limit} giỏ cùng lúc. Vui lòng hoàn tất hoặc hủy một giỏ, hoặc thử lại sau ${Math.ceil(retryAfterSeconds / 60)} phút`,
    { maxCarts: limit, retryAfterSeconds },
  );
}

// ---------- API ----------

/** POST /api/carts – tạo giỏ và giữ phòng HOLD_MINUTES phút. Trả cartToken đúng một lần. */
async function createCart({ stay, rooms, addons, source }, { user, ip }) {
  const token = crypto.randomBytes(32).toString('hex');
  const guestKey = user ? null : guestKeyOf(ip);
  const cart = await db.withTransaction(async (client) => {
    const settings = await pricingRepo.loadSettings(client);
    if (rooms.length > settings.MAX_ROOMS_PER_BOOKING) {
      throw unprocessable('MAX_ROOMS', `Mỗi đơn tối đa ${settings.MAX_ROOMS_PER_BOOKING} phòng`);
    }
    await assertCartLimit(client, { userId: user?.id, guestKey }, settings.MAX_CARTS_PER_GUEST);
    const lines = await pricing.priceRooms(stay, rooms, client);
    const addonLines = await pricing.priceAddons(addons, { nights: stay.nights, roomCount: rooms.length }, client);

    // Giỏ dùng mã tạm CART-<id>; mã đơn ML-ddmm-nnnn (BR17) cấp khi checkout (MB01-105)
    const { rows: seq } = await client.query("SELECT nextval(pg_get_serial_sequence('bookings', 'id'))::int AS id");
    const { rows } = await client.query(
      `INSERT INTO bookings (id, code, user_id, check_in, check_out, adults, children, status, source, cart_token_hash, hold_expires_at, guest_key)
       VALUES ($9::int, 'CART-' || $9::int, $1, $2, $3, $4, $5, 'holding', $6, $7, now() + make_interval(mins => $8), $10)
       RETURNING *`,
      [
        user ? user.id : null,
        stay.checkIn,
        stay.checkOut,
        rooms.reduce((s, r) => s + r.adults, 0),
        rooms.reduce((s, r) => s + r.children, 0),
        source,
        hashToken(token),
        settings.HOLD_MINUTES,
        seq[0].id,
        guestKey,
      ],
    );
    await holdRooms(client, rows[0], lines);
    await replaceAddons(client, rows[0].id, addonLines);
    return { cart: await recalc(client, rows[0].id, settings), settings };
  });
  return { ...toDto(cart.cart, cart.settings), cartToken: token };
}

async function getCart(id, access) {
  const settings = await pricingRepo.loadSettings();
  const cart = await loadCart(id, access);
  assertOpen(cart);
  return toDto(cart, settings);
}

/** Khung chung cho các thao tác sửa giỏ: khóa dòng giỏ, kiểm tra quyền và hạn giữ, tính lại tổng. */
function mutate(id, access, fn) {
  return db.withTransaction(async (client) => {
    const settings = await pricingRepo.loadSettings(client);
    const cart = await loadCart(id, access, client, { forUpdate: true });
    assertOpen(cart);
    await fn(client, cart, settings);
    const updated = await recalc(client, id, settings, customerOf(cart, access));
    return { ...toDto(updated, settings), promotionRemoved: updated.promotionRemoved };
  });
}

/** POST /api/carts/:id/rooms – thêm một phòng (≤ MAX_ROOMS_PER_BOOKING, BR08). Không gia hạn giữ phòng. */
function addRoom(id, access, room) {
  return mutate(id, access, async (client, cart, settings) => {
    if (cart.details.length >= settings.MAX_ROOMS_PER_BOOKING) {
      throw unprocessable('MAX_ROOMS', `Mỗi đơn tối đa ${settings.MAX_ROOMS_PER_BOOKING} phòng`, {
        maxRoomsPerBooking: settings.MAX_ROOMS_PER_BOOKING,
      });
    }
    const stay = { checkIn: cart.check_in, checkOut: cart.check_out, nights: cart.nights };
    const lines = await pricing.priceRooms(stay, [room], client);
    await holdRooms(client, cart, lines);
    await client.query('UPDATE bookings SET adults = adults + $2, children = children + $3 WHERE id = $1', [id, room.adults, room.children]);
  });
}

function findDetail(cart, detailId) {
  const detail = cart.details.find((d) => d.id === detailId);
  if (!detail) throw notFound('Không tìm thấy phòng trong giỏ');
  return detail;
}

/** PATCH /api/carts/:id/rooms/:detailId – đổi gói giá hoặc số khách của một phòng (FR04.01, FR04.03). */
function updateRoom(id, detailId, access, changes) {
  return mutate(id, access, async (client, cart) => {
    const detail = findDetail(cart, detailId);
    const room = {
      roomTypeSlug: detail.slug,
      ratePlan: changes.ratePlan ?? detail.plan_code,
      adults: changes.adults ?? detail.adults,
      children: changes.children ?? detail.children,
    };
    const stay = { checkIn: cart.check_in, checkOut: cart.check_out, nights: cart.nights };
    const [line] = await pricing.priceRooms(stay, [room], client);
    const nightly = line.nightly.map((n) => ({ date: n.date, season: n.season, isWeekend: n.isWeekend, price: n.price }));
    await client.query(
      `UPDATE booking_details SET rate_plan_id = $2, adults = $3, children = $4, price_per_night = $5, subtotal = $6, nightly_prices = $7
        WHERE id = $1`,
      [detailId, line.plan.id, line.adults, line.children, line.pricePerNight, line.subtotal, JSON.stringify(nightly)],
    );
    await client.query(
      `UPDATE bookings SET adults = (SELECT SUM(adults) FROM booking_details WHERE booking_id = $1),
                           children = (SELECT SUM(children) FROM booking_details WHERE booking_id = $1)
        WHERE id = $1`,
      [id],
    );
  });
}

/** DELETE /api/carts/:id/rooms/:detailId – bỏ một phòng và nhả khóa giữ của phòng đó. */
function removeRoom(id, detailId, access) {
  return mutate(id, access, async (client, cart) => {
    const detail = findDetail(cart, detailId);
    if (cart.details.length === 1) {
      throw unprocessable('CART_EMPTY', 'Giỏ phải còn ít nhất 1 phòng; dùng DELETE /api/carts/{id} để hủy giỏ');
    }
    await client.query("DELETE FROM room_locks WHERE booking_id = $1 AND room_id = $2 AND lock_type = 'hold'", [id, detail.room_id]);
    await client.query('DELETE FROM booking_details WHERE id = $1', [detailId]);
    await client.query('UPDATE bookings SET adults = adults - $2, children = children - $3 WHERE id = $1', [id, detail.adults, detail.children]);
    await clampAddons(client, cart, cart.details.length - 1);
  });
}

/** PUT /api/carts/:id/addons – đặt lại toàn bộ dịch vụ thêm (FR04.02). */
function setAddons(id, access, items) {
  return mutate(id, access, async (client, cart) => {
    const addonLines = await pricing.priceAddons(items, { nights: cart.nights, roomCount: cart.details.length }, client);
    await replaceAddons(client, id, addonLines);
  });
}

/**
 * POST /api/carts/:id/promotion – kiểm tra và áp mã ưu đãi (UC11, BR14). Giỏ đã có mã khác thì trả
 * PROMO_ALREADY_APPLIED để hỏi khách; khách đồng ý thì gửi lại với replace = true (R1).
 */
function applyPromotion(id, access, { code, replace }) {
  return mutate(id, access, async (client, cart) => {
    const promo = await promotions.findByCode(client, code);
    const discount = await promotions.evaluate(client, promo, cart, customerOf(cart, access));
    if (cart.promotion && cart.promotion.code !== code && !replace) {
      throw unprocessable('PROMO_ALREADY_APPLIED', `Đơn đã dùng mã ${cart.promotion.code}. Bạn có muốn thay bằng mã mới?`, {
        currentCode: cart.promotion.code,
        currentDiscount: cart.discount_amount,
        newDiscount: discount,
      });
    }
    await promotions.attach(client, id, promo, discount);
  });
}

/** DELETE /api/carts/:id/promotion – gỡ mã, tính lại tổng. Giỏ không có mã cũng trả giỏ bình thường. */
function removePromotion(id, access) {
  return mutate(id, access, (client) => promotions.detach(client, id));
}

/**
 * Kiểm tra lại mã ngay trước khi đặt (R9): mã vừa hết lượt, hết hạn hoặc khách đã dùng đủ lượt thì gỡ mã, tính lại tổng
 * và trả lỗi kèm tổng mới; giữ nguyên thì trả null. Người gọi phải COMMIT rồi mới ném lỗi, để việc gỡ mã được lưu.
 */
async function recheckPromotion(client, cart, customer) {
  const promo = await promotions.lockAttached(client, cart.id);
  try {
    await promotions.evaluate(client, promo, cart, customer);
    return null;
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    await promotions.detach(client, cart.id);
    const settings = await pricingRepo.loadSettings(client);
    const updated = toDto(await recalc(client, cart.id, settings, customer), settings);
    return new HttpError(err.status, err.code, `${err.message}. Mã đã được gỡ, vui lòng xem lại tổng tiền`, {
      ...err.details,
      removedCode: promo.code,
      pricing: updated.pricing,
    });
  }
}

/** DELETE /api/carts/:id – khách hủy giỏ, nhả phòng ngay (FR03.04). */
async function cancelCart(id, access) {
  await db.withTransaction(async (client) => {
    const cart = await loadCart(id, access, client, { forUpdate: true });
    if (cart.status !== 'holding') throw cartClosed();
    await client.query("DELETE FROM room_locks WHERE booking_id = $1 AND lock_type = 'hold'", [id]);
    await promotions.release(client, id);
    await client.query(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Khách hủy giỏ đặt phòng', updated_at = now()
        WHERE id = $1`,
      [id],
    );
  });
}

module.exports = {
  createCart, getCart, addRoom, updateRoom, removeRoom, setAddons, applyPromotion, removePromotion, recheckPromotion,
  cancelCart, hashToken, loadCart, assertOpen, toDto,
};
