const { Router } = require('express');
const service = require('./audit.service');
const { authenticate, requirePermission } = require('../../middlewares/auth');

// MB01-87: Xem nhật ký thao tác quản trị (chỉ Quản trị viên)
const router = Router();

router.get('/audit-logs', authenticate, requirePermission('audit.view'), async (req, res) => {
  res.json(await service.list(req.query));
});

module.exports = router;
