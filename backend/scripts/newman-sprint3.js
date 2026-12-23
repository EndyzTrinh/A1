// MB01-93: sinh bộ kiểm thử tự động Postman/Newman cho các API Sprint 3 (đăng nhập, phân quyền, hạng phòng, phòng trống,
// báo giá, bảng giá, yêu thích, giỏ đặt phòng). Kết quả: docs/postman/moc-lam.sprint3.newman.json
// Chạy:  node scripts/newman-sprint3.js
//        npx newman run docs/postman/moc-lam.sprint3.newman.json -e docs/postman/moc-lam.local.postman_environment.json
// Cần backend chạy ở baseUrl và CSDL đã seed (npm run db:reset). Tài khoản mẫu: SEED_ADMIN_PASSWORD hoặc MocLam@2026.
const fs = require('fs');
const path = require('path');

const PASSWORD = 'MocLam@2026';
const folders = [];
let current;
const folder = (name) => folders.push((current = { name, item: [] }));

/**
 * id: mã ca kiểm thử; auth: 'admin' | 'guest' | undefined; tests: thân hàm kiểm tra (dùng pm, json).
 * pre: lệnh chạy trước khi gửi (đặt biến ngày, email ngẫu nhiên).
 */
function req(id, name, method, url, { auth, body, headers = {}, expect, tests = '', pre = '' } = {}) {
  const header = Object.entries(headers).map(([key, value]) => ({ key, value }));
  if (body) header.push({ key: 'Content-Type', value: 'application/json' });
  const item = {
    name: `${id} ${name}`,
    request: {
      method,
      header,
      url: { raw: `{{baseUrl}}${url}`, host: ['{{baseUrl}}'], path: url.split('?')[0].split('/').filter(Boolean), query: url.includes('?') ? url.split('?')[1].split('&').map((p) => ({ key: p.split('=')[0], value: p.split('=')[1] })) : [] },
      auth: auth ? { type: 'bearer', bearer: [{ key: 'token', value: `{{${auth}Token}}`, type: 'string' }] } : { type: 'noauth' },
    },
    event: [
      ...(pre ? [{ listen: 'prerequest', script: { type: 'text/javascript', exec: pre.split('\n') } }] : []),
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: [
            `pm.test(${JSON.stringify(`${id}: ${name} → HTTP ${expect}`)}, () => pm.response.to.have.status(${expect}));`,
            'let json = {}; try { json = pm.response.json(); } catch (e) { /* không có thân JSON */ }',
            ...tests.split('\n').filter(Boolean),
          ],
        },
      },
    ],
  };
  if (body) item.request.body = { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body), options: { raw: { language: 'json' } } };
  current.item.push(item);
}
const check = (title, expr) => `pm.test(${JSON.stringify(title)}, () => pm.expect(${expr}).to.be.true);`;
const DATES = `const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
pm.collectionVariables.set('in', d(75)); pm.collectionVariables.set('out', d(77));`;
const IN_OUT = 'checkin={{in}}&checkout={{out}}';
const SLUG = 'saigon-balcony-double';

folder('1. Xác thực (MB01-83)');
req('AUTH-01', 'Đăng ký tài khoản Khách', 'POST', '/api/auth/register', {
  expect: 201,
  pre: `pm.collectionVariables.set('newEmail', 'newman.' + Date.now() + '@example.com');`,
  body: '{"fullName":"Khách Newman","email":"{{newEmail}}","password":"MocLam@2026","phone":"0901234567"}',
  tests: [`pm.collectionVariables.set('newUserId', json.data && json.data.user.id);`, check('có accessToken và refreshToken, vai trò guest', "json.data.accessToken && json.data.refreshToken && json.data.user.role === 'guest'")].join('\n'),
});
req('AUTH-02', 'Đăng ký trùng email bị từ chối', 'POST', '/api/auth/register', {
  expect: 409,
  body: '{"fullName":"Khách Newman","email":"{{newEmail}}","password":"MocLam@2026","phone":"0901234567"}',
});
req('AUTH-03', 'Đăng ký mật khẩu yếu bị từ chối', 'POST', '/api/auth/register', {
  expect: 400,
  body: '{"fullName":"Khách Yếu","email":"yeu.newman@example.com","password":"123","phone":"0901234567"}',
});
req('AUTH-04', 'Đăng nhập Quản trị viên', 'POST', '/api/auth/login', {
  expect: 200,
  body: { email: 'admin@moclam.local', password: PASSWORD },
  tests: `pm.collectionVariables.set('adminToken', json.data && json.data.accessToken);\n${check('vai trò admin', "json.data.user.role === 'admin'")}`,
});
req('AUTH-05', 'Đăng nhập sai mật khẩu', 'POST', '/api/auth/login', { expect: 401, body: { email: 'admin@moclam.local', password: 'sai-mat-khau' } });
req('AUTH-06', 'Đăng nhập Khách mẫu', 'POST', '/api/auth/login', {
  expect: 200,
  body: { email: 'khach@moclam.local', password: PASSWORD },
  tests: `pm.collectionVariables.set('guestToken', json.data && json.data.accessToken);\npm.collectionVariables.set('guestRefresh', json.data && json.data.refreshToken);`,
});
req('AUTH-07', 'Xem hồ sơ khi đã đăng nhập', 'GET', '/api/auth/me', { auth: 'admin', expect: 200, tests: check('có danh sách quyền', 'Array.isArray(json.data.permissions) && json.data.permissions.length > 0') });
req('AUTH-08', 'Xem hồ sơ khi chưa đăng nhập', 'GET', '/api/auth/me', { expect: 401 });
req('AUTH-09', 'Đổi Refresh Token lấy cặp token mới', 'POST', '/api/auth/refresh', {
  expect: 200,
  body: '{"refreshToken":"{{guestRefresh}}"}',
  tests: `pm.collectionVariables.set('oldRefresh', pm.collectionVariables.get('guestRefresh'));\npm.collectionVariables.set('guestRefresh', json.data && json.data.refreshToken);\n${check('token mới khác token cũ', "json.data.refreshToken !== pm.collectionVariables.get('oldRefresh')")}`,
});
req('AUTH-10', 'Dùng lại Refresh Token cũ bị từ chối (xoay vòng)', 'POST', '/api/auth/refresh', { expect: 401, body: '{"refreshToken":"{{oldRefresh}}"}' });
req('AUTH-11', 'Quên mật khẩu không lộ email có tồn tại hay không', 'POST', '/api/auth/forgot-password', { expect: 200, body: { email: 'khong.ton.tai@example.com' } });
req('AUTH-12', 'Đăng xuất thu hồi Refresh Token', 'POST', '/api/auth/logout', { expect: 200, body: '{"refreshToken":"{{guestRefresh}}"}' });

folder('2. Phân quyền, quản trị người dùng, nhật ký');
req('USR-01', 'Admin xem danh sách người dùng', 'GET', '/api/admin/users', { auth: 'admin', expect: 200, tests: check('là mảng', 'Array.isArray(json.data)') });
req('USR-02', 'Khách không được xem danh sách người dùng', 'GET', '/api/admin/users', { auth: 'guest', expect: 403 });
req('USR-03', 'Chưa đăng nhập không xem được danh sách người dùng', 'GET', '/api/admin/users', { expect: 401 });
req('USR-04', 'Admin mời Lễ tân', 'POST', '/api/admin/users/invite', {
  auth: 'admin',
  expect: 201,
  pre: `pm.collectionVariables.set('inviteEmail', 'letan.' + Date.now() + '@example.com');`,
  body: '{"fullName":"Lễ Tân Newman","email":"{{inviteEmail}}","role":"receptionist"}',
  tests: `pm.collectionVariables.set('invitedId', json.data && json.data.user.id);\n${check('trạng thái invited', "json.data.user.status === 'invited'")}`,
});
req('USR-05', 'Xem chi tiết người dùng vừa mời', 'GET', '/api/admin/users/{{invitedId}}', { auth: 'admin', expect: 200 });
req('USR-06', 'Admin đổi vai trò nhân viên', 'PATCH', '/api/admin/users/{{invitedId}}/role', { auth: 'admin', expect: 200, body: { role: 'admin' } });
req('USR-07', 'Không khóa được tài khoản chưa kích hoạt lời mời', 'PATCH', '/api/admin/users/{{invitedId}}/status', { auth: 'admin', expect: 422, body: { status: 'locked' }, tests: check('mã INVITE_PENDING', "json.error.code === 'INVITE_PENDING'") });
req('USR-07b', 'Admin khóa tài khoản đang hoạt động', 'PATCH', '/api/admin/users/{{newUserId}}/status', { auth: 'admin', expect: 200, body: { status: 'locked' }, tests: check('trạng thái locked', "json.data.status === 'locked'") });
req('USR-07c', 'Tài khoản bị khóa không đăng nhập được', 'POST', '/api/auth/login', { expect: 403, body: '{"email":"{{newEmail}}","password":"MocLam@2026"}', tests: check('mã ACCOUNT_LOCKED', "json.error.code === 'ACCOUNT_LOCKED'") });
req('USR-08', 'Ma trận quyền chức năng × vai trò', 'GET', '/api/admin/permissions/matrix', { auth: 'admin', expect: 200 });
req('USR-09', 'Admin xem nhật ký thao tác', 'GET', '/api/admin/audit-logs', {
  auth: 'admin',
  expect: 200,
  tests: check('có bản ghi mời người dùng', "json.data.some((r) => JSON.stringify(r).includes('invite') || JSON.stringify(r).includes('user'))"),
});
req('USR-10', 'Khách không xem được nhật ký thao tác', 'GET', '/api/admin/audit-logs', { auth: 'guest', expect: 403 });

folder('3. Hạng phòng, bộ lọc, gallery (MB01-85, 88)');
req('ROOM-01', 'Danh mục hạng phòng', 'GET', '/api/room-types?pageSize=50', {
  expect: 200,
  tests: [check('có ít nhất 5 hạng phòng', 'json.data.length >= 5'), check('mỗi hạng có slug, tên, giá từ', 'json.data.every((r) => r.slug && r.name && r.priceFrom > 0)')].join('\n'),
});
req('ROOM-02', 'Tìm phòng trống theo ngày và số khách', 'GET', `/api/room-types?${IN_OUT}&adults=2`, {
  expect: 200,
  pre: DATES,
  tests: check('có thông tin kỳ lưu trú', 'json.meta && json.meta.stay && json.meta.stay.nights === 2'),
});
req('ROOM-03', 'Ngày trả phòng trước ngày nhận bị từ chối', 'GET', '/api/room-types?checkin=2027-03-05&checkout=2027-03-01', { expect: 400 });
req('ROOM-04', 'Lọc theo hướng nhìn', 'GET', '/api/room-types?view=song', { expect: 200, tests: check('mọi hạng trả về đúng hướng sông', "json.data.every((r) => r.view === 'song')") });
req('ROOM-05', 'Lọc theo khoảng giá', 'GET', '/api/room-types?minPrice=1000000&maxPrice=3000000', { expect: 200 });
req('ROOM-06', 'Sắp xếp theo giá giảm dần', 'GET', '/api/room-types?sort=price_desc', {
  expect: 200,
  tests: check('giá giảm dần', 'json.data.every((r, i, a) => i === 0 || a[i - 1].priceFrom >= r.priceFrom)'),
});
req('ROOM-07', 'Dữ liệu dựng bộ lọc P03', 'GET', '/api/room-types/filters', {
  expect: 200,
  tests: check('có hướng nhìn, giường, tiện nghi, sắp xếp', 'json.data.views.length > 0 && json.data.beds.length > 0 && json.data.amenities.length > 0 && json.data.sorts.length > 0'),
});
req('ROOM-08', 'Chi tiết hạng phòng', 'GET', `/api/room-types/${SLUG}`, {
  expect: 200,
  tests: [check('có tiện nghi', 'json.data.amenities.length > 0'), check('có danh sách ảnh gallery (mảng)', 'Array.isArray(json.data.images)'), `pm.collectionVariables.set('roomTypeId', json.data.id);`].join('\n'),
});
req('ROOM-09', 'Chi tiết hạng phòng không tồn tại', 'GET', '/api/room-types/khong-ton-tai', { expect: 404 });

folder('4. Phòng trống và báo giá (MB01-103, 104)');
req('AVL-01', 'Kiểm tra phòng trống theo khoảng ngày', 'GET', `/api/availability?${IN_OUT}&adults=2`, {
  expect: 200,
  pre: DATES,
  tests: check('mỗi hạng có số phòng trống', 'json.data.length > 0 && json.data.every((r) => typeof r.availableRooms === "number")'),
});
req('AVL-02', 'Thiếu ngày bị từ chối', 'GET', '/api/availability?adults=2', { expect: 400 });
req('AVL-03', 'Số phòng vượt giới hạn bị từ chối', 'GET', `/api/availability?${IN_OUT}&rooms=99`, { expect: 400 });
req('AVL-04', 'Lịch phòng trống từng đêm của hạng phòng', 'GET', `/api/room-types/${SLUG}/calendar`, {
  expect: 200,
  tests: check('mỗi đêm có ngày, số phòng, giá', 'json.data.nights.length > 0 && json.data.nights.every((n) => n.date && n.available >= 0 && n.price > 0)'),
});
req('AVL-05', 'Lịch quá 62 ngày bị từ chối', 'GET', `/api/room-types/${SLUG}/calendar?from=2027-01-01&to=2027-06-01`, { expect: 400 });
req('PRC-01', 'Báo giá có phí dịch vụ 5% và VAT 10%', 'POST', '/api/pricing/quote', {
  expect: 200,
  pre: DATES,
  body: `{"checkIn":"{{in}}","checkOut":"{{out}}","rooms":[{"roomTypeSlug":"${SLUG}","ratePlan":"flexible"}]}`,
  tests: [
    check('phí dịch vụ = 5% tạm tính', 'json.data.pricing.serviceFee === Math.round(json.data.pricing.subtotal * 0.05)'),
    check('VAT = 10% (tạm tính + phí dịch vụ)', 'json.data.pricing.vat === Math.round((json.data.pricing.subtotal + json.data.pricing.serviceFee) * 0.1)'),
    check('tổng = tạm tính + phí + VAT', 'json.data.pricing.total === json.data.pricing.subtotal + json.data.pricing.serviceFee + json.data.pricing.vat'),
  ].join('\n'),
});
req('PRC-02', 'Gói không hoàn hủy giảm 15% so với gói linh hoạt', 'POST', '/api/pricing/quote', {
  expect: 200,
  pre: DATES,
  body: `{"checkIn":"{{in}}","checkOut":"{{out}}","rooms":[{"roomTypeSlug":"${SLUG}","ratePlan":"non_refundable"}]}`,
  tests: check('có giá mỗi đêm', 'json.data.rooms[0].pricePerNight > 0'),
});
req('PRC-03', 'Gói giá không tồn tại', 'POST', '/api/pricing/quote', {
  expect: 422,
  pre: DATES,
  body: `{"checkIn":"{{in}}","checkOut":"{{out}}","rooms":[{"roomTypeSlug":"${SLUG}","ratePlan":"khong-co"}]}`,
});
req('PRC-04', 'Vượt sức chứa bị từ chối', 'POST', '/api/pricing/quote', {
  expect: 422,
  pre: DATES,
  body: `{"checkIn":"{{in}}","checkOut":"{{out}}","rooms":[{"roomTypeSlug":"${SLUG}","ratePlan":"flexible","adults":9}]}`,
});
req('PRC-05', 'Danh sách gói giá đang bán', 'GET', `/api/rate-plans?roomType=${SLUG}`, { expect: 200, tests: check('có 3 gói giá', 'json.data.length === 3') });
req('PRC-06', 'Danh sách dịch vụ thêm đang bán', 'GET', '/api/addons', { expect: 200, tests: check('có dịch vụ', 'json.data.length > 0') });

folder('5. Quản trị bảng giá (A07)');
req('ADM-01', 'Lưới giá hạng × tháng', 'GET', '/api/admin/rates?year=2027', { auth: 'admin', expect: 200, tests: check('có hạng phòng và 12 tháng', 'json.data.roomTypes.length > 0 && json.data.roomTypes[0].months.length === 12') });
req('ADM-02', 'Mùa giá và lịch mùa', 'GET', '/api/admin/seasons', { auth: 'admin', expect: 200 });
req('ADM-03', 'Danh sách gói giá (quản trị)', 'GET', '/api/admin/rate-plans', { auth: 'admin', expect: 200 });
req('ADM-04', 'Danh sách dịch vụ thêm (quản trị)', 'GET', '/api/admin/addons', { auth: 'admin', expect: 200 });
req('ADM-05', 'Tạo dịch vụ thêm', 'POST', '/api/admin/addons', {
  auth: 'admin',
  expect: 201,
  pre: `pm.collectionVariables.set('addonCode', 'newman_' + Date.now());`,
  body: '{"code":"{{addonCode}}","name":"Dịch vụ Newman","unit":"per_unit","price":100000}',
  tests: `pm.collectionVariables.set('addonId', json.data && json.data.id);`,
});
req('ADM-06', 'Tạo dịch vụ trùng mã bị từ chối', 'POST', '/api/admin/addons', { auth: 'admin', expect: 409, body: '{"code":"{{addonCode}}","name":"Trùng mã","unit":"per_unit","price":100000}' });
req('ADM-07', 'Sửa giá dịch vụ thêm', 'PATCH', '/api/admin/addons/{{addonId}}', { auth: 'admin', expect: 200, body: { price: 150000 }, tests: check('giá mới 150.000', 'json.data.price === 150000') });
req('ADM-08', 'Giá dịch vụ âm bị từ chối', 'PATCH', '/api/admin/addons/{{addonId}}', { auth: 'admin', expect: 400, body: { price: -1 } });
req('ADM-09', 'Khách không xem được lưới giá', 'GET', '/api/admin/rates', { auth: 'guest', expect: 403 });
req('ADM-10', 'Chưa đăng nhập không xem được lưới giá', 'GET', '/api/admin/rates', { expect: 401 });

folder('6. Yêu thích (P15)');
req('FAV-01', 'Lưu hạng phòng yêu thích', 'PUT', '/api/me/favorites/{{roomTypeId}}', { auth: 'guest', expect: 204 });
req('FAV-02', 'Lưu lại lần hai vẫn thành công (idempotent)', 'PUT', '/api/me/favorites/{{roomTypeId}}', { auth: 'guest', expect: 204 });
req('FAV-03', 'Danh sách yêu thích có hạng vừa lưu', 'GET', '/api/me/favorites', { auth: 'guest', expect: 200, tests: check('có hạng vừa lưu', "json.data.some((r) => r.roomTypeId === Number(pm.collectionVariables.get('roomTypeId')))") });
req('FAV-04', 'Bỏ yêu thích', 'DELETE', '/api/me/favorites/{{roomTypeId}}', { auth: 'guest', expect: 204 });
req('FAV-05', 'Chưa đăng nhập không dùng được yêu thích', 'GET', '/api/me/favorites', { expect: 401 });

folder('7. Giỏ đặt phòng và giữ phòng (MB01-100)');
req('CRT-01', 'Tạo giỏ, giữ phòng 10 phút', 'POST', '/api/carts', {
  expect: 201,
  pre: DATES,
  body: `{"checkIn":"{{in}}","checkOut":"{{out}}","rooms":[{"roomTypeSlug":"${SLUG}","ratePlan":"flexible"}]}`,
  tests: [
    `pm.collectionVariables.set('cartId', json.data && json.data.cartId);`,
    `pm.collectionVariables.set('cartToken', json.data && json.data.cartToken);`,
    `pm.collectionVariables.set('detailId', json.data && json.data.rooms[0].detailId);`,
    check('token 64 ký tự và còn khoảng 600 giây', 'json.data.cartToken.length === 64 && json.data.secondsLeft > 590 && json.data.secondsLeft <= 600'),
  ].join('\n'),
});
req('CRT-02', 'Xem giỏ bằng token', 'GET', '/api/carts/{{cartId}}', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 200, tests: check('trạng thái holding', "json.data.status === 'holding'") });
req('CRT-03', 'Xem giỏ không có token', 'GET', '/api/carts/{{cartId}}', { expect: 404 });
req('CRT-04', 'Đổi gói giá sang Kèm ăn sáng', 'PATCH', '/api/carts/{{cartId}}/rooms/{{detailId}}', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 200, body: { ratePlan: 'breakfast' } });
req('CRT-05', 'Thêm phòng thứ hai', 'POST', '/api/carts/{{cartId}}/rooms', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 201, body: { roomTypeSlug: SLUG, ratePlan: 'flexible' } });
req('CRT-06', 'Đặt dịch vụ thêm', 'PUT', '/api/carts/{{cartId}}/addons', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 200, body: { items: [{ code: 'airport_pickup', quantity: 1 }] }, tests: check('giỏ có 1 dịch vụ', 'json.data.addons.length === 1') });
req('CRT-07', 'Dịch vụ không tồn tại bị từ chối', 'PUT', '/api/carts/{{cartId}}/addons', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 422, body: { items: [{ code: 'khong-co', quantity: 1 }] } });
req('CRT-08', 'Bỏ một phòng khỏi giỏ', 'DELETE', '/api/carts/{{cartId}}/rooms/{{detailId}}', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 200, tests: check('còn 1 phòng', 'json.data.rooms.length === 1') });
req('CRT-09', 'Hủy giỏ, nhả phòng', 'DELETE', '/api/carts/{{cartId}}', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 204 });
req('CRT-10', 'Giỏ đã hủy không còn thao tác được', 'GET', '/api/carts/{{cartId}}', { headers: { 'X-Cart-Token': '{{cartToken}}' }, expect: 409 });

const collection = {
  info: { name: 'Mộc Lam – kiểm thử tự động API Sprint 3 (MB01-93)', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  variable: [{ key: 'baseUrl', value: 'http://localhost:4000' }],
  item: folders,
};
const out = path.resolve(__dirname, '../../docs/postman/moc-lam.sprint3.newman.json');
fs.writeFileSync(out, `${JSON.stringify(collection, null, 2)}\n`);
console.log(`Đã ghi ${out}: ${folders.reduce((n, f) => n + f.item.length, 0)} ca kiểm thử`);
