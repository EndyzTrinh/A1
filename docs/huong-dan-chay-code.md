# Hướng dẫn chạy code (Sprint 3)

## Cần cài

- Node.js 20 trở lên (khuyên dùng 22)
- PostgreSQL 16: cài trực tiếp, hoặc Docker Desktop rồi chạy `docker compose up -d db` ở thư mục gốc repo

## Lần đầu

```bash
git checkout development && git pull
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env

# Nếu tự cài PostgreSQL (không dùng Docker), tạo user và 2 CSDL:
#   CREATE USER boutique WITH PASSWORD 'boutique';
#   CREATE DATABASE boutique OWNER boutique;
#   CREATE DATABASE boutique_test OWNER boutique;

cd backend
npm install
npm run db:migrate              # tạo bảng
npm run db:seed                 # 10 hạng phòng, 50 phòng, 12 tiện nghi, 3 tài khoản mẫu
npm run dev                     # API: http://localhost:4000/api  · Swagger: http://localhost:4000/api/docs

# Mở terminal khác
cd frontend
npm install
npm run dev                     # Website: http://localhost:3000  · Trang tìm phòng: /phong
```

Muốn xóa sạch dữ liệu và nạp lại: `npm run db:reset` (trong `backend`).

Tài khoản mẫu (mật khẩu `MocLam@2026`, đổi bằng `SEED_ADMIN_PASSWORD`):

| Email | Vai trò |
|---|---|
| admin@moclam.local | Quản trị viên |
| letan@moclam.local | Lễ tân |
| khach@moclam.local | Khách |

API đăng nhập (MB01-83) chưa có. Để thử API quản trị trên Swagger/Postman, lấy token tạm:

```bash
cd backend
npm run dev:token -- admin@moclam.local
```

Dán vào nút **Authorize** trên Swagger.

## Trang quản trị người dùng (A10, MB01-39)

- Mở http://localhost:3000/admin/nguoi-dung. Trang gọi API MB01-86 từ trình duyệt, cần `NEXT_PUBLIC_API_URL` trong `frontend/.env.local` (mặc định http://localhost:4000).
- Chưa có API đăng nhập (MB01-83), nên tạm dán Access Token: chạy `npm run dev:token -- admin@moclam.local` trong thư mục backend. Token Lễ tân (`letan@moclam.local`) chỉ xem được Ma trận quyền.
- Chức năng: tìm, lọc theo vai trò và trạng thái, mời nhân viên (dev trả link kích hoạt mở trang /admin/kich-hoat), đổi vai trò Lễ tân ↔ Quản trị viên, khóa / mở khóa, tạo link đặt lại mật khẩu, xem ma trận quyền.
- Khi MB01-83 xong, trang đăng nhập lưu token vào sessionStorage khóa `moclam.accessToken` (xem frontend/lib/clientApi.js) là trang A10 dùng được ngay.

## Bảng giá và dịch vụ (A07, MB01-42)

Mở http://localhost:3000/admin/bang-gia bằng token Quản trị viên (`npm run dev:token -- admin@moclam.local`).
Có 4 tab: lưới giá hạng × tháng (giá ngày thường / cuối tuần theo mùa), sửa % mùa và lịch mùa (không cho chồng lấn, báo ngày còn trống),
gói giá (điều chỉnh %, số tiền/đêm, hoàn hủy, hạng áp dụng) và dịch vụ thêm. API: `GET /api/admin/rates`, `GET /api/admin/seasons`,
`PATCH /api/admin/seasons/{id}`, `PUT /api/admin/season-periods`, `GET|POST /api/admin/rate-plans`, `PATCH /api/admin/rate-plans/{id}`,
`GET|POST /api/admin/addons`, `PATCH /api/admin/addons/{id}` (quyền `rates.manage`, có ghi nhật ký thao tác).
Chưa làm: sửa giá riêng từng ngày (bảng `seasonal_rates`), để Sprint sau nếu khách sạn cần.

## Mã ưu đãi, lịch sử và hủy đơn (MB01-111, 115, 116)

Kéo code mới về phải chạy `npm run db:reset` (xóa dữ liệu dev, nạp lại) để có bảng mới và 4 mã mẫu DIRECT10, STAY3, LOVE, LOWSEASON300.

- `POST /api/carts/{id}/promotion` `{ "code": "DIRECT10" }` áp mã, `DELETE` để gỡ. Thay mã khác gửi thêm `"replace": true`.
- `GET /api/me/bookings?tab=upcoming|completed|cancelled` đơn của thành viên.
- `GET /api/bookings/{id}/cancel-quote` rồi `POST /api/bookings/{id}/cancel` `{ "reason": "change_plan" }` (chủ đơn, hoặc X-Cart-Token).
- Khi IPN VNPay/MoMo xác nhận đơn (MB01-113, 114): ghi `payments.status = 'paid'` và gọi `promotions.consume(client, bookingId)`
  trong cùng giao dịch để trừ lượt mã; hủy đơn đã trả tiền cần có dòng `payments` này để tạo yêu cầu hoàn.

## Hạng phòng yêu thích (MB01-43)

Khách đăng nhập bấm biểu tượng trái tim ở trang Phòng nghỉ (P03) hoặc Chi tiết phòng (P04); danh sách xem ở Tài khoản → tab Yêu thích.
Chưa đăng nhập thì chuyển sang trang Đăng nhập. API: `GET /api/me/favorites`, `PUT|DELETE /api/me/favorites/{roomTypeId}` (quyền `favorites.manage`,
chỉ vai trò Khách; tối đa 50 hạng). Trong lúc chờ API đăng nhập (MB01-83), có thể thử bằng token `npm run dev:token -- khach@moclam.local`
dán vào sessionStorage khóa `moclam.accessToken`.

## Giao diện khách hàng (Sprint 3: MB01-36, 37, 38, 90)

| Đường dẫn | Màn hình Figma | API dùng |
|---|---|---|
| `/` | P01 Trang chủ | `GET /api/room-types?sort=popular` (3 hạng nổi bật) |
| `/phong` | P03 Phòng nghỉ, tìm phòng, bộ lọc | `GET /api/room-types`, `GET /api/room-types/filters` |
| `/phong/<slug>` | P04 Chi tiết hạng phòng, giá từng đêm | `GET /api/room-types/:slug` |
| `/dang-nhap`, `/dang-ky`, `/quen-mat-khau` | P14 | `POST /api/auth/login`, `/register`, `/forgot-password` (MB01-83, **chưa có**), `/reset-password` (đã có) |
| `/tai-khoan` | P15 (phần Hồ sơ) | `GET /api/auth/me` (MB01-83, chưa có) |

- Khi API MB01-83 chưa có, form đăng nhập/đăng ký báo "cần API đăng nhập (MB01-83)". Nếu backend đặt tên endpoint khác, sửa `frontend/lib/auth.js` (`AUTH_ENDPOINTS`). Đăng nhập thành công cần trả `data.accessToken`; token lưu vào sessionStorage khóa `moclam.accessToken`, trang A10 dùng chung.
- Ảnh hạng phòng (`/images/rooms/*.jpg` trong dữ liệu mẫu) chưa có, giao diện tự dùng ảnh mẫu `public/images/site/room.jpg`. Ảnh trong `public/images/site/` lấy từ file Figma, là ảnh AI minh họa, cần thay bằng ảnh thật của khách sạn.
- Mobile (MB01-90): menu toàn màn hình, thanh "Gọi | Đặt phòng" cố định đáy, bộ lọc mở toàn màn hình, thanh giá cố định đáy ở trang chi tiết, vùng chạm ≥ 44 px. Đã kiểm tra ở 375 px và 1440 px (không tràn ngang).
- Nút "Đặt ngay" đang tắt cho tới khi có API giữ phòng và đặt phòng (Sprint 4).

## Chạy test

```bash
cd backend
npm test          # toàn bộ: unit + API (cần CSDL boutique_test, test tự xóa và dựng lại CSDL này)
npm run test:unit # chỉ unit test, không cần CSDL
```

GitHub Actions (`.github/workflows/ci.yml`) chạy test backend và build frontend ở mỗi pull request vào `development`.

## Cấu trúc

```
backend/
  src/app.js                    Express app, Helmet, CORS, Swagger, router
  src/modules/rooms/            MB01-85 + MB01-88: danh mục, tìm phòng trống, lọc nâng cao
  src/modules/users/            MB01-86: quản lý tài khoản, phân quyền (A10)
  src/modules/auth/             Kích hoạt lời mời, đặt lại mật khẩu (MB01-83 thêm đăng ký/đăng nhập vào đây)
  src/middlewares/auth.js       Xác thực JWT + RBAC theo bảng role_permissions
  src/docs/openapi.yaml         Tài liệu Swagger
  tests/unit, tests/api         Jest + Supertest
database/
  migrations/                   Script tạo bảng (chạy theo thứ tự tên file)
  seeds/                        Dữ liệu mẫu
frontend/
  app/page.js                   P01 Trang chủ (khung)
  app/phong/page.js             P03 Phòng nghỉ / kết quả tìm phòng, gọi API MB01-85, MB01-88
```

Thêm bảng mới: tạo file `database/migrations/002_ten_ngan.sql`, không sửa file đã chạy.

## API Sprint 3

| Phương thức | Đường dẫn | Jira | Quyền |
|---|---|---|---|
| GET | `/api/room-types` | MB01-85, MB01-88 | Công khai |
| GET | `/api/room-types/filters` | MB01-88 | Công khai |
| GET | `/api/room-types/{slug}` | MB01-85 | Công khai |
| GET | `/api/admin/users` | MB01-86 | `users.manage` (Quản trị viên) |
| POST | `/api/admin/users/invite` | MB01-86 | `users.manage` |
| GET | `/api/admin/users/{id}` | MB01-86 | `users.manage` |
| PATCH | `/api/admin/users/{id}/role` | MB01-86 | `users.manage` |
| PATCH | `/api/admin/users/{id}/status` | MB01-86 | `users.manage` |
| POST | `/api/admin/users/{id}/reset-password` | MB01-86 | `users.manage` |
| GET | `/api/admin/permissions/matrix` | MB01-86 | `permissions.view` (Lễ tân, Quản trị viên) |
| POST | `/api/auth/accept-invite` | MB01-86 | Có token mời |
| POST | `/api/auth/reset-password` | MB01-86 | Có token đặt lại |

Ví dụ tìm phòng: `GET /api/room-types?checkin=2026-12-21&checkout=2026-12-23&adults=2&children=1&view=song&balcony=true&bathtub=lo-thien&amenities=wifi,minibar&sort=price_asc`

## Quy tắc nghiệp vụ đã áp dụng

- BR01 email duy nhất (không phân biệt hoa thường); BR02 mật khẩu ≥ 8 ký tự có chữ và số, băm bcrypt
- BR04 link đặt lại mật khẩu 30 phút, dùng một lần; BR05 3 vai trò, nhân viên chỉ tạo qua lời mời
- BR06 ngày nhận ≥ hôm nay (giờ VN), ngày trả > ngày nhận, tối đa 30 đêm, đặt trước tối đa 365 ngày
- BR07 số khách không vượt sức chứa; vượt mọi hạng thì gợi ý đặt nhiều phòng (tối đa 3, BR08)
- BR10 phòng trống = phòng hoạt động trừ khóa giữ còn hạn, khóa bảo trì, đơn Đang giữ / Chờ thanh toán / Đã xác nhận / Đã nhận phòng giao với khoảng ngày
- BR11 (một phần) phụ thu cuối tuần đêm thứ Sáu, thứ Bảy; bảng giá mùa và gói giá làm ở MB01-98, MB01-99
- UC06 luồng 6a: hết phòng thì gợi ý khoảng ngày ±3 ngày còn phòng

## Giả định cần nhóm xác nhận

- Dữ liệu 10 hạng phòng, 50 phòng của Mộc Lam Boutique Hotel (MB01-82) là giả định của nhóm (ghi "gđ" trong database/seeds/001_du_lieu_mau.sql); giá cơ bản bình quân ≈ 2,5 triệu đ/đêm, khớp giả định GĐ4 của báo cáo.
- Lời mời nhân viên hiệu lực 72 giờ. Chưa gửi email (MB01-117); ngoài production API trả link để test.
- Admin không tự khóa, tự đổi vai trò của mình (để luôn còn ít nhất một Quản trị viên). Tài khoản Khách không nâng lên nhân viên được.
- Mặc định 2 người lớn khi có chọn ngày mà không truyền số khách (theo Figma "2 khách").

## Ghi log và nhật ký thao tác (MB01-87)

- Mỗi request được ghi 1 dòng log JSON (thời gian, phương thức, đường dẫn, mã trạng thái, thời gian xử lý, người dùng, IP) và có mã `X-Request-Id` trong header trả về. Lỗi 500 trả kèm `error.requestId` để tra log.
- Cấu hình trong `.env`: `LOG_LEVEL` (debug, info, warn, error, silent) và `LOG_FILE` (vd `logs/app.log`; bỏ trống thì chỉ in ra màn hình). Thư mục `logs/` không đưa lên Git.
- Xem nhanh lỗi: `grep '"level":"error"' backend/logs/app.log` (hoặc dùng `jq`).
- Thao tác quản trị (mời nhân viên, đổi vai trò, khóa/mở khóa, đặt lại mật khẩu) được ghi vào bảng `audit_logs`. Quản trị viên xem qua `GET /api/admin/audit-logs` (Swagger, nhóm "Nhật ký thao tác").
- Khi thêm API quản trị mới (bảng giá, mã ưu đãi, đơn đặt phòng...), gọi `audit.record(req, { action, entity, entityId, before, after })` sau khi thao tác thành công.
- Sau khi kéo code mới: `npm run db:migrate` để tạo bảng `audit_logs` (migration 003).

## Công cụ lập trình (MB01-64)

| Việc | Lệnh (trong `backend` hoặc `frontend`) |
|---|---|
| Kiểm tra lỗi code (ESLint) | `npm run lint`, tự sửa được thì `npm run lint:fix` |
| Định dạng code (Prettier) | `npm run format`; chỉ kiểm tra: `npm run format:check` |
| Xuất collection Postman từ Swagger | `npm run docs:postman` (trong `backend`) |

- Cấu hình dùng chung ở gốc repo: `.editorconfig`, `.prettierrc.json`. VS Code đã bật format khi lưu (`.vscode/settings.json`), cần cài extension ESLint và Prettier (đã gợi ý trong `.vscode/extensions.json`).
- CI chạy `npm run lint` ở cả backend và frontend. Lỗi làm CI đỏ, cảnh báo thì không. Code cũ chưa được định dạng lại hàng loạt; file nào sửa thì chạy `npx prettier --write <file>`.
- **Postman**: Import `docs/postman/moc-lam.postman_collection.json` và `docs/postman/moc-lam.local.postman_environment.json`, chọn environment **Mộc Lam – local**, dán token vào biến `accessToken` (lấy từ `POST /api/auth/login` hoặc `npm run dev:token`). API đổi thì chạy lại `npm run docs:postman` rồi commit. Tạo Postman Workspace dùng chung của nhóm vẫn làm tay trên postman.com (Import hai file này vào workspace).

