const { HttpError } = require('../utils/httpError');
const logger = require('../utils/logger');

function notFoundRoute(req, res, next) {
  next(new HttpError(404, 'ROUTE_NOT_FOUND', `Không có API ${req.method} ${req.path}`));
}

// Middleware bắt lỗi tập trung; MB01-87: lỗi 500 được ghi log kèm mã yêu cầu và trả mã này cho client
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    err = new HttpError(400, 'INVALID_JSON', 'Dữ liệu gửi lên không phải JSON hợp lệ');
  }
  if (err.code === '23505') {
    err = new HttpError(409, 'DUPLICATE', 'Dữ liệu đã tồn tại');
  }
  if (!(err instanceof HttpError)) {
    logger.error('unhandled_error', { requestId: req.id, method: req.method, path: req.originalUrl, err });
    err = new HttpError(500, 'INTERNAL_ERROR', 'Lỗi hệ thống, vui lòng thử lại sau');
  }
  const body = { error: { code: err.code, message: err.message } };
  if (err.details) body.error.details = err.details;
  if (err.status >= 500 && req.id) body.error.requestId = req.id;
  res.status(err.status).json(body);
}

module.exports = { notFoundRoute, errorHandler };
