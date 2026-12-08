const { db } = require('../helpers');

afterAll(() => db.pool.end());

describe('Dữ liệu giá theo SRS 1.1 (BR11, BR12, BR30, FR06.04)', () => {
  test('lịch mùa phủ kín 01/12/2026 – 31/12/2027, mỗi ngày đúng một mùa', async () => {
    const { rows } = await db.query(`
      SELECT d::date AS day, count(p.id)::int AS n
      FROM generate_series('2026-12-01'::date, '2027-12-31'::date, interval '1 day') d
      LEFT JOIN season_periods p ON d::date BETWEEN p.start_date AND p.end_date
      GROUP BY d ORDER BY d`);
    expect(rows).toHaveLength(396);
    expect(rows.filter((r) => r.n !== 1)).toEqual([]);
  });

  test('Tết Nguyên đán 2027 thuộc mùa Lễ Tết +40%', async () => {
    const { rows } = await db.query(`
      SELECT s.code, s.adjust_pct::float AS pct FROM season_periods p JOIN seasons s ON s.id = p.season_id
      WHERE DATE '2027-02-06' BETWEEN p.start_date AND p.end_date`);
    expect(rows).toEqual([{ code: 'holiday', pct: 40 }]);
  });

  test('3 gói giá áp cho cả 10 hạng phòng, phụ thu cuối tuần 15%', async () => {
    const plans = await db.query('SELECT count(*)::int AS n FROM rate_plan_room_types');
    expect(plans.rows[0].n).toBe(30);
    const wk = await db.query('SELECT DISTINCT weekend_surcharge_pct::float AS pct FROM room_types');
    expect(wk.rows).toEqual([{ pct: 15 }]);
  });

  test('6 dịch vụ thêm có giới hạn số lượng', async () => {
    const { rows } = await db.query('SELECT code, max_quantity FROM addons ORDER BY sort_order');
    expect(rows.map((r) => [r.code, r.max_quantity])).toEqual([
      ['airport_pickup', 2], ['extra_breakfast', 4], ['spa_60', 4],
      ['decoration', 1], ['early_checkin', 1], ['late_checkout', 1],
    ]);
  });
});
