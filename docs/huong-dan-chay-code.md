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
npm run db:seed                 # 6 hạng phòng, 22 phòng, 12 tiện nghi, 3 tài khoản mẫu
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
node -e "const db=require('./src/db');const {signAccessToken}=require('./src/middlewares/auth');db.query(\"SELECT u.id, r.code role FROM users u JOIN roles r ON r.id=u.role_id WHERE email='admin@moclam.local'\").then(r=>{console.log(signAccessToken(r.rows[0],'8h'));db.pool.end()})"
```

Dán vào nút **Authorize** trên Swagger.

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

- Dữ liệu 6 hạng phòng, giá, số phòng, hướng nhìn là dữ liệu mẫu theo tài liệu Figma; Vinh thay bằng dữ liệu thật ở MB01-82.
- Lời mời nhân viên hiệu lực 72 giờ. Chưa gửi email (MB01-117); ngoài production API trả link để test.
- Admin không tự khóa, tự đổi vai trò của mình (để luôn còn ít nhất một Quản trị viên). Tài khoản Khách không nâng lên nhân viên được.
- Mặc định 2 người lớn khi có chọn ngày mà không truyền số khách (theo Figma "2 khách").
