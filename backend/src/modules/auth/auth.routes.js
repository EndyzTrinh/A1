const { Router } = require('express');
const service = require('./auth.service');

// Đăng ký / đăng nhập / refresh token thuộc MB01-83 (Phát) sẽ thêm vào router này.
const router = Router();

router.post('/accept-invite', async (req, res) => {
  await service.acceptInvite(req.body || {});
  res.json({ data: { message: 'Kích hoạt tài khoản thành công, vui lòng đăng nhập' } });
});

router.post('/reset-password', async (req, res) => {
  await service.resetPassword(req.body || {});
  res.json({ data: { message: 'Đã đặt lại mật khẩu, vui lòng đăng nhập' } });
});

module.exports = router;
