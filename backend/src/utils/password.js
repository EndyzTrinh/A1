const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { badRequest } = require('./httpError');

const BCRYPT_ROUNDS = 10;

/** BR02: tối thiểu 8 ký tự, có cả chữ và số. */
function assertPasswordPolicy(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72
      || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw badRequest('Mật khẩu tối thiểu 8 ký tự, có cả chữ và số', { field: 'password' });
  }
}

const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

/** Token một lần: gửi token gốc cho người dùng, chỉ lưu SHA-256 trong CSDL. */
function createOneTimeToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

module.exports = { assertPasswordPolicy, hashPassword, createOneTimeToken, hashToken };
