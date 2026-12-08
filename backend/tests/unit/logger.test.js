const { createLogger } = require('../../src/utils/logger');

function capture(level) {
  const lines = [];
  const log = createLogger({ level, stream: { write: (s) => lines.push(JSON.parse(s)) } });
  return { log, lines };
}

describe('MB01-87 – logger', () => {
  test('ghi JSON có thời gian, mức, thông điệp và trường kèm theo', () => {
    const { log, lines } = capture('info');
    log.info('request', { requestId: 'abc', status: 200 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 'info', msg: 'request', requestId: 'abc', status: 200 });
    expect(new Date(lines[0].time).toString()).not.toBe('Invalid Date');
  });

  test('bỏ qua mức thấp hơn ngưỡng; silent không ghi gì', () => {
    const a = capture('warn');
    a.log.info('x'); a.log.debug('y'); a.log.warn('z'); a.log.error('w');
    expect(a.lines.map((l) => l.level)).toEqual(['warn', 'error']);
    const b = capture('silent');
    b.log.error('x');
    expect(b.lines).toHaveLength(0);
  });

  test('đổi Error thành name, message, stack', () => {
    const { log, lines } = capture('debug');
    log.error('boom', { err: new Error('hỏng') });
    expect(lines[0].err).toMatchObject({ name: 'Error', message: 'hỏng' });
    expect(lines[0].err.stack).toContain('hỏng');
  });
});
