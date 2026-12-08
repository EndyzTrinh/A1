const { Router } = require('express');
const service = require('./users.service');
const { authenticate, requirePermission } = require('../../middlewares/auth');
const audit = require('../audit/audit.service');

// MB01-86: API quản lý tài khoản và phân quyền cho Quản trị viên (màn hình A10)
const router = Router();
router.use(authenticate);

const manage = requirePermission('users.manage');

router.get('/users', manage, async (req, res) => {
  res.json(await service.listUsers(req.query));
});

router.post('/users/invite', manage, async (req, res) => {
  const data = await service.inviteStaff(req.body || {}, req.user);
  await audit.record(req, {
    action: 'users.invite', entity: 'user', entityId: data.user.id,
    after: { email: data.user.email, role: data.user.role, status: data.user.status },
  });
  res.status(201).json({ data });
});

router.get('/users/:id', manage, async (req, res) => {
  res.json({ data: await service.getUser(service.parseId(req.params.id)) });
});

router.patch('/users/:id/role', manage, async (req, res) => {
  const id = service.parseId(req.params.id);
  const before = await service.getUser(id);
  const data = await service.changeRole(id, req.body?.role, req.user);
  await audit.record(req, {
    action: 'users.change_role', entity: 'user', entityId: id, before: { role: before.role }, after: { role: data.role },
  });
  res.json({ data });
});

router.patch('/users/:id/status', manage, async (req, res) => {
  const id = service.parseId(req.params.id);
  const before = await service.getUser(id);
  const data = await service.changeStatus(id, req.body?.status, req.user);
  await audit.record(req, {
    action: data.status === 'locked' ? 'users.lock' : 'users.unlock', entity: 'user', entityId: id,
    before: { status: before.status }, after: { status: data.status },
  });
  res.json({ data });
});

router.post('/users/:id/reset-password', manage, async (req, res) => {
  const id = service.parseId(req.params.id);
  const data = await service.adminResetPassword(id, req.user);
  // Không lưu link/token đặt lại mật khẩu vào nhật ký
  await audit.record(req, { action: 'users.reset_password', entity: 'user', entityId: id });
  res.json({ data });
});

router.get('/permissions/matrix', requirePermission('permissions.view', 'users.manage'), async (req, res) => {
  res.json({ data: await service.permissionMatrix() });
});

module.exports = router;
