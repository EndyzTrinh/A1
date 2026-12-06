const { Router } = require('express');
const service = require('./rooms.service');
const { parseStay, parseFilters } = require('./rooms.validators');

const router = Router();

// MB01-85 + MB01-88: danh mục, tìm phòng trống, lọc nâng cao
router.get('/room-types', async (req, res) => {
  const { stay, guests } = parseStay(req.query);
  const options = parseFilters(req.query);
  res.json(await service.searchRoomTypes({ stay, guests, ...options }));
});

router.get('/room-types/filters', async (req, res) => {
  res.json({ data: await service.getFilterOptions() });
});

router.get('/room-types/:slug', async (req, res) => {
  const { stay, guests } = parseStay(req.query);
  res.json({ data: await service.getRoomType(req.params.slug, { stay, guests }) });
});

module.exports = router;
