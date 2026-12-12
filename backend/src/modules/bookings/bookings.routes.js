const { Router } = require('express');
const service = require('./bookings.service');
const { parseHoldRequest } = require('./bookings.validators');
const { authenticate } = require('../../middlewares/auth');

const router = Router();

// Khách không đăng nhập vẫn giữ phòng được; có gửi token thì token phải đúng để gắn đơn với tài khoản.
const optionalAuth = (req, res, next) => (req.get('authorization') ? authenticate(req, res, next) : next());

// MB01-101: khóa giữ phòng tạm thời 10 phút
router.post('/booking-holds', optionalAuth, async (req, res) => {
  const data = await service.createHold(parseHoldRequest(req.body), req.user?.id ?? null);
  res.status(201).json({ data });
});

// MB01-102: khách hủy giữ phòng, phòng trống lại ngay
router.delete('/booking-holds/:code', async (req, res) => {
  await service.releaseHold(req.params.code, req.get('x-hold-token'));
  res.status(204).end();
});

module.exports = router;
