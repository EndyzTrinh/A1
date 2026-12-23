# Kết quả kiểm thử tự động API Sprint 3 bằng Postman/Newman (MB01-93)

- Ngày chạy: 23/12/2026, backend `development` (3fdcfe6) chạy ở http://localhost:4000, CSDL vừa `npm run db:reset`.
- Công cụ: Newman 6.2.3, bộ kiểm thử `docs/postman/moc-lam.sprint3.newman.json` (sinh bằng `backend/scripts/newman-sprint3.js`).
- Phạm vi: các API Sprint 3: xác thực, phân quyền và quản trị người dùng, nhật ký, hạng phòng/bộ lọc/chi tiết, phòng trống, báo giá, bảng giá quản trị, yêu thích, giỏ đặt phòng. Không gồm API tạo đơn, hủy đơn, mã ưu đãi (Sprint 4–5).

## Tổng kết

| Chỉ số | Kết quả |
|---|---|
| Ca kiểm thử (request) | 69 |
| Ca đạt | 69 |
| Ca không đạt | 0 |
| Kiểm tra (assertion) | 102, không đạt 0 |

## Chi tiết từng ca

| Mã ca | HTTP | Số kiểm tra | Kết quả |
|---|---|---|---|
| AUTH-01 Đăng ký tài khoản Khách | 201 | 2 | Đạt |
| AUTH-02 Đăng ký trùng email bị từ chối | 409 | 1 | Đạt |
| AUTH-03 Đăng ký mật khẩu yếu bị từ chối | 400 | 1 | Đạt |
| AUTH-04 Đăng nhập Quản trị viên | 200 | 2 | Đạt |
| AUTH-05 Đăng nhập sai mật khẩu | 401 | 1 | Đạt |
| AUTH-06 Đăng nhập Khách mẫu | 200 | 1 | Đạt |
| AUTH-07 Xem hồ sơ khi đã đăng nhập | 200 | 2 | Đạt |
| AUTH-08 Xem hồ sơ khi chưa đăng nhập | 401 | 1 | Đạt |
| AUTH-09 Đổi Refresh Token lấy cặp token mới | 200 | 2 | Đạt |
| AUTH-10 Dùng lại Refresh Token cũ bị từ chối (xoay vòng) | 401 | 1 | Đạt |
| AUTH-11 Quên mật khẩu không lộ email có tồn tại hay không | 200 | 1 | Đạt |
| AUTH-12 Đăng xuất thu hồi Refresh Token | 200 | 1 | Đạt |
| USR-01 Admin xem danh sách người dùng | 200 | 2 | Đạt |
| USR-02 Khách không được xem danh sách người dùng | 403 | 1 | Đạt |
| USR-03 Chưa đăng nhập không xem được danh sách người dùng | 401 | 1 | Đạt |
| USR-04 Admin mời Lễ tân | 201 | 2 | Đạt |
| USR-05 Xem chi tiết người dùng vừa mời | 200 | 1 | Đạt |
| USR-06 Admin đổi vai trò nhân viên | 200 | 1 | Đạt |
| USR-07 Không khóa được tài khoản chưa kích hoạt lời mời | 422 | 2 | Đạt |
| USR-07b Admin khóa tài khoản đang hoạt động | 200 | 2 | Đạt |
| USR-07c Tài khoản bị khóa không đăng nhập được | 403 | 2 | Đạt |
| USR-08 Ma trận quyền chức năng × vai trò | 200 | 1 | Đạt |
| USR-09 Admin xem nhật ký thao tác | 200 | 2 | Đạt |
| USR-10 Khách không xem được nhật ký thao tác | 403 | 1 | Đạt |
| ROOM-01 Danh mục hạng phòng | 200 | 3 | Đạt |
| ROOM-02 Tìm phòng trống theo ngày và số khách | 200 | 2 | Đạt |
| ROOM-03 Ngày trả phòng trước ngày nhận bị từ chối | 400 | 1 | Đạt |
| ROOM-04 Lọc theo hướng nhìn | 200 | 2 | Đạt |
| ROOM-05 Lọc theo khoảng giá | 200 | 1 | Đạt |
| ROOM-06 Sắp xếp theo giá giảm dần | 200 | 2 | Đạt |
| ROOM-07 Dữ liệu dựng bộ lọc P03 | 200 | 2 | Đạt |
| ROOM-08 Chi tiết hạng phòng | 200 | 3 | Đạt |
| ROOM-09 Chi tiết hạng phòng không tồn tại | 404 | 1 | Đạt |
| AVL-01 Kiểm tra phòng trống theo khoảng ngày | 200 | 2 | Đạt |
| AVL-02 Thiếu ngày bị từ chối | 400 | 1 | Đạt |
| AVL-03 Số phòng vượt giới hạn bị từ chối | 400 | 1 | Đạt |
| AVL-04 Lịch phòng trống từng đêm của hạng phòng | 200 | 2 | Đạt |
| AVL-05 Lịch quá 62 ngày bị từ chối | 400 | 1 | Đạt |
| PRC-01 Báo giá có phí dịch vụ 5% và VAT 10% | 200 | 4 | Đạt |
| PRC-02 Gói không hoàn hủy giảm 15% so với gói linh hoạt | 200 | 2 | Đạt |
| PRC-03 Gói giá không tồn tại | 422 | 1 | Đạt |
| PRC-04 Vượt sức chứa bị từ chối | 422 | 1 | Đạt |
| PRC-05 Danh sách gói giá đang bán | 200 | 2 | Đạt |
| PRC-06 Danh sách dịch vụ thêm đang bán | 200 | 2 | Đạt |
| ADM-01 Lưới giá hạng × tháng | 200 | 2 | Đạt |
| ADM-02 Mùa giá và lịch mùa | 200 | 1 | Đạt |
| ADM-03 Danh sách gói giá (quản trị) | 200 | 1 | Đạt |
| ADM-04 Danh sách dịch vụ thêm (quản trị) | 200 | 1 | Đạt |
| ADM-05 Tạo dịch vụ thêm | 201 | 1 | Đạt |
| ADM-06 Tạo dịch vụ trùng mã bị từ chối | 409 | 1 | Đạt |
| ADM-07 Sửa giá dịch vụ thêm | 200 | 2 | Đạt |
| ADM-08 Giá dịch vụ âm bị từ chối | 400 | 1 | Đạt |
| ADM-09 Khách không xem được lưới giá | 403 | 1 | Đạt |
| ADM-10 Chưa đăng nhập không xem được lưới giá | 401 | 1 | Đạt |
| FAV-01 Lưu hạng phòng yêu thích | 204 | 1 | Đạt |
| FAV-02 Lưu lại lần hai vẫn thành công (idempotent) | 204 | 1 | Đạt |
| FAV-03 Danh sách yêu thích có hạng vừa lưu | 200 | 2 | Đạt |
| FAV-04 Bỏ yêu thích | 204 | 1 | Đạt |
| FAV-05 Chưa đăng nhập không dùng được yêu thích | 401 | 1 | Đạt |
| CRT-01 Tạo giỏ, giữ phòng 10 phút | 201 | 2 | Đạt |
| CRT-02 Xem giỏ bằng token | 200 | 2 | Đạt |
| CRT-03 Xem giỏ không có token | 404 | 1 | Đạt |
| CRT-04 Đổi gói giá sang Kèm ăn sáng | 200 | 1 | Đạt |
| CRT-05 Thêm phòng thứ hai | 201 | 1 | Đạt |
| CRT-06 Đặt dịch vụ thêm | 200 | 2 | Đạt |
| CRT-07 Dịch vụ không tồn tại bị từ chối | 422 | 1 | Đạt |
| CRT-08 Bỏ một phòng khỏi giỏ | 200 | 2 | Đạt |
| CRT-09 Hủy giỏ, nhả phòng | 204 | 1 | Đạt |
| CRT-10 Giỏ đã hủy không còn thao tác được | 409 | 1 | Đạt |

## Ca không đạt và ghi chú

Lần chạy cuối không có ca nào không đạt.


Lần chạy đầu có 3 kiểm tra không đạt, nguyên nhân do kỳ vọng sai trong bộ kiểm thử, không phải lỗi API, đã sửa bộ kiểm thử:

- AUTH-12: đăng xuất trả 200 theo OpenAPI, bộ kiểm thử từng chờ 204.
- USR-07: tài khoản mới mời (chưa kích hoạt) bị từ chối khóa với 422 `INVITE_PENDING` đúng nghiệp vụ; thêm ca USR-07b/07c khóa tài khoản đang hoạt động và kiểm tra không đăng nhập được (403 `ACCOUNT_LOCKED`).
- ROOM-07: biểu thức kiểm tra trả số thay vì true/false.

## Phát hiện ngoài bộ kiểm thử

- Ảnh hạng phòng: API trả đường dẫn `/images/rooms/*-01.jpg` nhưng thư mục `frontend/public/images/rooms` chưa có file, trình duyệt báo 404 và trang dùng ảnh thay thế. Cần bổ sung ảnh thật (trang đã ghi chú "Ảnh minh họa").

## Cách chạy lại

```
cd backend && npm run db:reset && npm run dev
npx newman run docs/postman/moc-lam.sprint3.newman.json -e docs/postman/moc-lam.local.postman_environment.json
```

Bộ kiểm thử tạo thêm dữ liệu (tài khoản khách, tài khoản mời, dịch vụ thêm, giỏ) nên nên chạy trên CSDL dev vừa reset, không chạy trên dữ liệu thật.
