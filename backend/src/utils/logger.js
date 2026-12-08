// MB01-87: Ghi log hệ thống dạng JSON, mỗi dòng một sự kiện (dễ lọc bằng grep/jq hoặc đưa vào công cụ giám sát).
// Không cần thư viện ngoài. Cấu hình qua biến môi trường:
//   LOG_LEVEL = debug | info | warn | error | silent  (mặc định: info; khi chạy test: silent)
//   LOG_FILE  = đường dẫn file để ghi thêm (vd logs/app.log); bỏ trống thì chỉ in ra màn hình
const fs = require('fs');
const path = require('path');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

function createLogger({ level, file, stream = process.stdout } = {}) {
  const min = LEVELS[level] ?? LEVELS.info;
  let fileStream = null;
  if (file) {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fileStream = fs.createWriteStream(file, { flags: 'a' });
  }

  function write(lvl, msg, fields = {}) {
    if (LEVELS[lvl] < min) return;
    const entry = { time: new Date().toISOString(), level: lvl, msg, ...fields };
    if (fields.err instanceof Error) {
      entry.err = { name: fields.err.name, message: fields.err.message, stack: fields.err.stack };
    }
    const line = `${JSON.stringify(entry)}\n`;
    stream.write(line);
    if (fileStream) fileStream.write(line);
  }

  return {
    level: level || 'info',
    debug: (msg, f) => write('debug', msg, f),
    info: (msg, f) => write('info', msg, f),
    warn: (msg, f) => write('warn', msg, f),
    error: (msg, f) => write('error', msg, f),
  };
}

const defaultLevel = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info');
const logger = createLogger({ level: defaultLevel, file: process.env.LOG_FILE });

module.exports = logger;
module.exports.createLogger = createLogger;
module.exports.LEVELS = LEVELS;
