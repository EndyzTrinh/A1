const { Router } = require('express');
const service = require('./rates.service');
const v = require('./rates.validators');
const { authenticate, requirePermission } = require('../../middlewares/auth');
const audit = require('../audit/audit.service');
const { todayIn } = require('../../utils/dates');
const config = require('../../config');

// MB01-42: API màn hình A07 Bảng giá, gói giá, dịch vụ thêm (quyền rates.manage, chỉ Quản trị viên – BR05).
// Mọi thay đổi ghi nhật ký thao tác (MB01-87).
const router = Router();
const guard = [authenticate, requirePermission('rates.manage')];

router.get('/rates', guard, async (req, res) => {
  const year = v.parseYear(req.query.year) || Number(todayIn(config.timezone).slice(0, 4));
  res.json({ data: await service.rateGrid(year) });
});

router.get('/seasons', guard, async (req, res) => {
  res.json({ data: await service.listSeasons() });
});

router.patch('/seasons/:id', guard, async (req, res) => {
  const id = v.parseId(req.params.id);
  const before = await service.getSeason(id);
  const data = await service.updateSeason(id, v.season(req.body || {}));
  await audit.record(req, { action: 'rates.season_update', entity: 'season', entityId: id, before, after: data });
  res.json({ data });
});

router.put('/season-periods', guard, async (req, res) => {
  const periods = v.periods(req.body);
  const before = await service.listSeasons();
  const data = await service.replacePeriods(periods, req.user.id);
  await audit.record(req, {
    action: 'rates.season_periods_replace', entity: 'season_periods', entityId: null,
    before: { periods: before.periods.map(({ id, ...p }) => p) }, after: { periods: data.periods.map(({ id, ...p }) => p) },
  });
  res.json({ data });
});

router.get('/rate-plans', guard, async (req, res) => {
  res.json({ data: await service.listRatePlans() });
});

router.post('/rate-plans', guard, async (req, res) => {
  const data = await service.saveRatePlan(null, v.ratePlan(req.body || {}, { create: true }), v.checkRatePlan);
  await audit.record(req, { action: 'rates.rate_plan_create', entity: 'rate_plan', entityId: data.id, after: data });
  res.status(201).json({ data });
});

router.patch('/rate-plans/:id', guard, async (req, res) => {
  const id = v.parseId(req.params.id);
  const before = service.mapRatePlan(await service.getRatePlan(id));
  const data = await service.saveRatePlan(id, v.ratePlan(req.body || {}, { create: false }), v.checkRatePlan);
  await audit.record(req, { action: 'rates.rate_plan_update', entity: 'rate_plan', entityId: id, before, after: data });
  res.json({ data });
});

router.get('/addons', guard, async (req, res) => {
  res.json({ data: await service.listAddons() });
});

router.post('/addons', guard, async (req, res) => {
  const data = await service.createAddon(v.addon(req.body || {}, { create: true }));
  await audit.record(req, { action: 'rates.addon_create', entity: 'addon', entityId: data.id, after: data });
  res.status(201).json({ data });
});

router.patch('/addons/:id', guard, async (req, res) => {
  const id = v.parseId(req.params.id);
  const before = await service.getAddon(id);
  const data = await service.updateAddon(id, v.addon(req.body || {}, { create: false }));
  await audit.record(req, { action: 'rates.addon_update', entity: 'addon', entityId: id, before, after: data });
  res.json({ data });
});

module.exports = router;
