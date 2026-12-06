const { parseStay, parseFilters } = require('../../src/modules/rooms/rooms.validators');

const NOW = new Date('2026-12-07T03:00:00Z'); // 10:00 ngày 07/12/2026 giờ VN

describe('parseStay – BR06, BR07', () => {
  test('không chọn ngày thì chỉ xem danh mục', () => {
    expect(parseStay({}, NOW)).toEqual({ stay: null, guests: null });
  });

  test('hợp lệ: mặc định 2 người lớn, 0 trẻ em', () => {
    const r = parseStay({ checkin: '2026-12-20', checkout: '2026-12-22' }, NOW);
    expect(r.stay).toEqual({ checkIn: '2026-12-20', checkOut: '2026-12-22', nights: 2 });
    expect(r.guests).toEqual({ adults: 2, children: 0 });
  });

  test.each([
    [{ checkin: '2026-12-20' }, 'checkout'],
    [{ checkin: '2026-12-06', checkout: '2026-12-08' }, 'checkin'], // quá khứ
    [{ checkin: '2026-12-20', checkout: '2026-12-20' }, 'checkout'], // ngày trả không sau ngày nhận
    [{ checkin: '2026-12-20', checkout: '2027-01-20' }, 'checkout'], // 31 đêm
    [{ checkin: '2027-12-20', checkout: '2027-12-21' }, 'checkin'], // quá 365 ngày
    [{ checkin: '2026-12-20', checkout: '2026-12-21', adults: '0' }, 'adults'],
  ])('từ chối %j', (query, field) => {
    expect(() => parseStay(query, NOW)).toThrow(expect.objectContaining({ status: 400, details: expect.objectContaining({ field }) }));
  });

  test('cho phép nhận phòng hôm nay và đúng 30 đêm', () => {
    expect(parseStay({ checkin: '2026-12-07', checkout: '2027-01-06' }, NOW).stay.nights).toBe(30);
  });
});

describe('parseFilters – MB01-88', () => {
  test('đọc danh sách, boolean và loại bồn tắm', () => {
    const r = parseFilters({ view: 'song,pho', balcony: 'true', bathtub: 'lo-thien', bed: 'king', amenities: 'wifi,minibar' });
    expect(r.filters).toMatchObject({
      views: ['song', 'pho'], balcony: true, bathtub: 'lo-thien', beds: ['king'], amenities: ['wifi', 'minibar'],
    });
    expect(r).toMatchObject({ sort: 'price_asc', page: 1, pageSize: 8, includeSoldOut: false });
  });

  test.each([
    [{ view: 'bien' }],
    [{ balcony: 'yes' }],
    [{ minPrice: '3000000', maxPrice: '1000000' }],
    [{ sort: 'random' }],
    [{ pageSize: '500' }],
  ])('từ chối %j', (query) => {
    expect(() => parseFilters(query)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
