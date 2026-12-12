const { Router } = require('express');
const service = require('./availability.service');
const { parseStay } = require('../rooms/rooms.validators');
const config = require('../../config');
const { badRequest } = require('../../utils/httpError');

const router = Router();

function list(value) {
  if (value === undefined || value === '') return [];
  return [...new Set(String(value).split(',').map((s) => s.trim()).filter(Boolean))];
}

// MB01-103: kiểm tra phòng trống theo khoảng ngày
router.get('/availability', async (req, res) => {
  const { stay, guests } = parseStay(req.query);
  if (!stay) throw badRequest('Cần chọn ngày nhận và ngày trả phòng', { field: 'checkin' });
  const raw = req.query.rooms ?? '1';
  const max = config.booking.maxRoomsPerBooking;
  if (!/^\d+$/.test(String(raw)) || Number(raw) < 1 || Number(raw) > max) {
    throw badRequest(`rooms phải trong khoảng 1 – ${max}`, { field: 'rooms' });
  }
  res.json(await service.checkAvailability({ stay, guests, slugs: list(req.query.roomType), rooms: Number(raw) }));
});

router.get('/room-types/:slug/calendar', async (req, res) => {
  res.json(await service.calendar(req.params.slug, req.query));
});

module.exports = router;
