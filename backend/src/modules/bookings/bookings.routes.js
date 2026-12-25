const { Router } = require('express');
const service = require('./bookings.service');
const audit = require('../audit/audit.service');
const { parseBookingRequest, parseBookingId, parseCancelRequest } = require('./bookings.validators');
const { optionalAuthenticate } = require('../../middlewares/auth');

const router = Router();

// MB01-105: tạo đơn đặt phòng từ giỏ. Quyền giống giỏ: X-Cart-Token, hoặc chủ giỏ đã đăng nhập.
router.post('/', optionalAuthenticate, async (req, res) => {
  const data = await service.createBooking(parseBookingRequest(req.body), {
    cartToken: req.get('x-cart-token'),
    user: req.user,
  });
  res.status(201).json({ data });
});

router.get('/:id', optionalAuthenticate, async (req, res) => {
  const data = await service.getBooking(parseBookingId(req.params.id), {
    cartToken: req.get('x-cart-token'),
    user: req.user,
  });
  res.json({ data });
});

// MB01-116: xem tiền hoàn dự kiến rồi hủy đơn (UC15, BR18)
router.get('/:id/cancel-quote', optionalAuthenticate, async (req, res) => {
  const data = await service.getCancelQuote(parseBookingId(req.params.id), {
    cartToken: req.get('x-cart-token'),
    user: req.user,
  });
  res.json({ data });
});

router.post('/:id/cancel', optionalAuthenticate, async (req, res) => {
  const id = parseBookingId(req.params.id);
  const data = await service.cancelBooking(id, parseCancelRequest(req.body), { cartToken: req.get('x-cart-token'), user: req.user });
  await audit.record(req, { action: 'booking.cancel', entity: 'booking', entityId: id, after: data.cancellation });
  res.json({ data });
});

module.exports = router;
