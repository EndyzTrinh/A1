const { Router } = require('express');
const service = require('./favorites.service');
const { authenticate, requirePermission } = require('../../middlewares/auth');

// MB01-43: API danh sách yêu thích của Khách (P03, P04, P15). Lễ tân / Quản trị viên không có quyền favorites.manage.
const router = Router();
router.use('/favorites', authenticate, requirePermission('favorites.manage'));

router.get('/favorites', async (req, res) => {
  const data = await service.list(req.user.id);
  res.json({ data, meta: { total: data.length } });
});

router.put('/favorites/:roomTypeId', async (req, res) => {
  await service.add(req.user.id, service.parseRoomTypeId(req.params.roomTypeId));
  res.status(204).end();
});

router.delete('/favorites/:roomTypeId', async (req, res) => {
  await service.remove(req.user.id, service.parseRoomTypeId(req.params.roomTypeId));
  res.status(204).end();
});

module.exports = router;
