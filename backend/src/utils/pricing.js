const { eachNight, weekday } = require('./dates');

const WEEKEND_NIGHTS = new Set([5, 6]); // đêm thứ Sáu, thứ Bảy (BR11)

/**
 * Giá từng đêm của một hạng phòng trong kỳ lưu trú.
 * Sprint 3: giá cơ bản + phụ thu cuối tuần. Bảng giá theo mùa (MB01-99) và
 * gói giá (MB01-98) sẽ thay hàm này ở Sprint 4, giữ nguyên dạng kết quả.
 */
function quoteStay(roomType, checkIn, checkOut) {
  const surcharge = Number(roomType.weekend_surcharge_pct || 0);
  const nightly = eachNight(checkIn, checkOut).map((date) => {
    const isWeekend = WEEKEND_NIGHTS.has(weekday(date));
    const price = Math.round(roomType.base_price * (isWeekend ? 1 + surcharge / 100 : 1));
    return { date, price, isWeekend };
  });
  const total = nightly.reduce((sum, n) => sum + n.price, 0);
  return {
    nights: nightly.length,
    nightly,
    total,
    averagePerNight: nightly.length ? Math.round(total / nightly.length) : 0,
  };
}

module.exports = { quoteStay };
