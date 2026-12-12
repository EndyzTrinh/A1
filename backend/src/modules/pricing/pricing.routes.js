const { Router } = require('express');
const service = require('./pricing.service');
const v = require('./pricing.validators');

const router = Router();

// MB01-104: báo giá tổng tiền (không giữ phòng) – P04, P09, chatbot quote_price
router.post('/pricing/quote', async (req, res) => {
  const body = req.body || {};
  const stay = v.parseStayBody(body);
  const rooms = v.parseRooms(body.rooms, 99); // giới hạn số phòng kiểm tra theo settings trong service
  res.json({ data: await service.quote({ stay, rooms, addons: v.parseAddons(body.addons) }) });
});

// Danh mục công khai cho màn chọn gói và add-on (P09, MB01-41)
router.get('/rate-plans', async (req, res) => {
  res.json({ data: await service.listRatePlans(req.query.roomType) });
});

router.get('/addons', async (req, res) => {
  res.json({ data: await service.listAddons() });
});

module.exports = router;
