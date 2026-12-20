const { Router } = require('express');
const service = require('./bookings.service');
const { parseBookingRequest, parseBookingId } = require('./bookings.validators');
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

module.exports = router;
