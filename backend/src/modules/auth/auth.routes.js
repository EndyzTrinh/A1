const { Router } = require('express');
const service = require('./auth.service');
const { authenticate } = require('../../middlewares/auth');

// MB01-83: đăng ký, đăng nhập (JWT), refresh token, đăng xuất, quên và đặt lại mật khẩu, hồ sơ cá nhân.
const router = Router();

router.post('/register', async (req, res) => {
  res.status(201).json({ data: await service.register(req.body || {}) });
});

router.post('/login', async (req, res) => {
  res.json({ data: await service.login(req.body || {}) });
});

router.post('/refresh', async (req, res) => {
  res.json({ data: await service.refresh(req.body || {}) });
});

router.post('/logout', async (req, res) => {
  await service.logout(req.body || {});
  res.json({ data: { message: 'Đã đăng xuất' } });
});

router.post('/forgot-password', async (req, res) => {
  await service.forgotPassword(req.body || {});
  // Cùng một thông báo dù email có tồn tại hay không (không lộ danh sách tài khoản)
  res.json({ data: { message: 'Nếu email đã đăng ký, liên kết đặt lại mật khẩu sẽ được gửi trong vài phút' } });
});

router.get('/me', authenticate, async (req, res) => {
  res.json({ data: await service.me(req.user) });
});

router.post('/accept-invite', async (req, res) => {
  await service.acceptInvite(req.body || {});
  res.json({ data: { message: 'Kích hoạt tài khoản thành công, vui lòng đăng nhập' } });
});

router.post('/reset-password', async (req, res) => {
  await service.resetPassword(req.body || {});
  res.json({ data: { message: 'Đã đặt lại mật khẩu, vui lòng đăng nhập' } });
});

module.exports = router;
