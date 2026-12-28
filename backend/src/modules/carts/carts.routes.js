const { Router } = require('express');
const service = require('./carts.service');
const v = require('../pricing/pricing.validators');
const promotions = require('../promotions/promotions.service');
const { optionalAuthenticate } = require('../../middlewares/auth');
const { badRequest } = require('../../utils/httpError');

// MB01-100: Giỏ đặt phòng. Khách vãng lai gửi header X-Cart-Token (trả về khi tạo giỏ);
// khách đã đăng nhập có thể dùng Bearer token thay cho X-Cart-Token với giỏ của mình.
const router = Router();
router.use(optionalAuthenticate);

const SOURCES = ['website', 'chatbot']; // 'reception' chỉ tạo qua API quản trị A03

function parseId(value, field) {
  if (!/^\d{1,9}$/.test(String(value))) throw badRequest(`${field} không hợp lệ`, { field });
  return Number(value);
}

const access = (req) => ({ cartToken: req.get('x-cart-token'), user: req.user });

router.post('/', async (req, res) => {
  const body = req.body || {};
  const source = body.source ?? 'website';
  if (!SOURCES.includes(source)) throw badRequest('source không hợp lệ', { field: 'source', allowed: SOURCES });
  const data = await service.createCart(
    { stay: v.parseStayBody(body), rooms: v.parseRooms(body.rooms, 99), addons: v.parseAddons(body.addons), source },
    { user: req.user, ip: req.ip },
  );
  res.status(201).json({ data });
});

router.get('/:id', async (req, res) => {
  res.json({ data: await service.getCart(parseId(req.params.id, 'id'), access(req)) });
});

router.post('/:id/rooms', async (req, res) => {
  const data = await service.addRoom(parseId(req.params.id, 'id'), access(req), v.parseRoom(req.body || {}));
  res.status(201).json({ data });
});

router.patch('/:id/rooms/:detailId', async (req, res) => {
  const body = req.body || {};
  const changes = {};
  if (body.ratePlan !== undefined) changes.ratePlan = v.parseRoom({ roomTypeSlug: 'x', ratePlan: body.ratePlan }).ratePlan;
  if (body.adults !== undefined) changes.adults = v.parseRoom({ roomTypeSlug: 'x', adults: body.adults }).adults;
  if (body.children !== undefined) changes.children = v.parseRoom({ roomTypeSlug: 'x', children: body.children }).children;
  if (!Object.keys(changes).length) throw badRequest('Không có thay đổi (ratePlan, adults, children)');
  const data = await service.updateRoom(parseId(req.params.id, 'id'), parseId(req.params.detailId, 'detailId'), access(req), changes);
  res.json({ data });
});

router.delete('/:id/rooms/:detailId', async (req, res) => {
  const data = await service.removeRoom(parseId(req.params.id, 'id'), parseId(req.params.detailId, 'detailId'), access(req));
  res.json({ data });
});

router.put('/:id/addons', async (req, res) => {
  const items = v.parseAddons((req.body || {}).items ?? []);
  res.json({ data: await service.setAddons(parseId(req.params.id, 'id'), access(req), items) });
});

// MB01-115: áp, thay, gỡ mã ưu đãi (UC11)
router.post('/:id/promotion', async (req, res) => {
  const body = req.body || {};
  if (body.replace !== undefined && typeof body.replace !== 'boolean') throw badRequest('replace không hợp lệ', { field: 'replace' });
  const id = parseId(req.params.id, 'id');
  try {
    const code = promotions.parseCode(body.code);
    res.json({ data: await service.applyPromotion(id, access(req), { code, replace: body.replace === true }) });
  } catch (err) {
    res.locals.wrongPromoCode = err.code === 'PROMO_INVALID'; // Rate Limiter chỉ đếm lần nhập mã không tồn tại
    throw err;
  }
});

router.delete('/:id/promotion', async (req, res) => {
  res.json({ data: await service.removePromotion(parseId(req.params.id, 'id'), access(req)) });
});

router.delete('/:id', async (req, res) => {
  await service.cancelCart(parseId(req.params.id, 'id'), access(req));
  res.status(204).end();
});

module.exports = router;
