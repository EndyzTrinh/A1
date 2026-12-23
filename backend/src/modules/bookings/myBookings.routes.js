const { Router } = require('express');
const service = require('./bookings.service');
const { parseHistoryQuery } = require('./bookings.validators');
const { authenticate, requirePermission } = require('../../middlewares/auth');

const router = Router();

// MB01-116: "Đơn của tôi" (P15, UC14)
router.get('/bookings', authenticate, requirePermission('bookings.own'), async (req, res) => {
  res.json(await service.listOwnBookings(req.user.id, parseHistoryQuery(req.query)));
});

module.exports = router;
