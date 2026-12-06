const { HttpError } = require('../utils/httpError');

function notFoundRoute(req, res, next) {
  next(new HttpError(404, 'ROUTE_NOT_FOUND', `Không có API ${req.method} ${req.path}`));
}

// Middleware bắt lỗi tập trung; MB01-87 bổ sung ghi log có mã yêu cầu
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    err = new HttpError(400, 'INVALID_JSON', 'Dữ liệu gửi lên không phải JSON hợp lệ');
  }
  if (err.code === '23505') {
    err = new HttpError(409, 'DUPLICATE', 'Dữ liệu đã tồn tại');
  }
  if (!(err instanceof HttpError)) {
    console.error(err);
    err = new HttpError(500, 'INTERNAL_ERROR', 'Lỗi hệ thống, vui lòng thử lại sau');
  }
  const body = { error: { code: err.code, message: err.message } };
  if (err.details) body.error.details = err.details;
  res.status(err.status).json(body);
}

module.exports = { notFoundRoute, errorHandler };
