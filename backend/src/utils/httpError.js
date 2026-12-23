class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

const badRequest = (message, details) => new HttpError(400, 'VALIDATION_ERROR', message, details);
const notFound = (message = 'Không tìm thấy dữ liệu') => new HttpError(404, 'NOT_FOUND', message);
const unprocessable = (code, message, details) => new HttpError(422, code, message, details);
const conflict = (message, code = 'CONFLICT') => new HttpError(409, code, message);

module.exports = { HttpError, badRequest, notFound, conflict, unprocessable };
