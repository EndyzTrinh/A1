const { Router } = require('express');
const service = require('./users.service');
const { authenticate, requirePermission } = require('../../middlewares/auth');

// MB01-86: API quản lý tài khoản và phân quyền cho Quản trị viên (màn hình A10)
const router = Router();
router.use(authenticate);

const manage = requirePermission('users.manage');

router.get('/users', manage, async (req, res) => {
  res.json(await service.listUsers(req.query));
});

router.post('/users/invite', manage, async (req, res) => {
  res.status(201).json({ data: await service.inviteStaff(req.body || {}, req.user) });
});

router.get('/users/:id', manage, async (req, res) => {
  res.json({ data: await service.getUser(service.parseId(req.params.id)) });
});

router.patch('/users/:id/role', manage, async (req, res) => {
  res.json({ data: await service.changeRole(service.parseId(req.params.id), req.body?.role, req.user) });
});

router.patch('/users/:id/status', manage, async (req, res) => {
  res.json({ data: await service.changeStatus(service.parseId(req.params.id), req.body?.status, req.user) });
});

router.post('/users/:id/reset-password', manage, async (req, res) => {
  res.json({ data: await service.adminResetPassword(service.parseId(req.params.id), req.user) });
});

router.get('/permissions/matrix', requirePermission('permissions.view', 'users.manage'), async (req, res) => {
  res.json({ data: await service.permissionMatrix() });
});

module.exports = router;
