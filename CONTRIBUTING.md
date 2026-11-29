# Quy ước làm việc với Git

## Nhánh (Git Flow)

| Nhánh | Mục đích |
|---|---|
| `main` | Bản phát hành ổn định, chỉ merge từ `release/*` hoặc `hotfix/*` |
| `development` | Nhánh tích hợp của Sprint, mọi tính năng merge vào đây |
| `feature/MB01-<số>-<mo-ta-ngan>` | Làm một Story/Task, tách từ `development` |
| `bugfix/MB01-<số>-<mo-ta-ngan>` | Sửa lỗi phát hiện khi kiểm thử |
| `release/v<x.y>` | Chốt bản cuối Sprint để demo |
| `hotfix/MB01-<số>-<mo-ta-ngan>` | Sửa gấp trên `main` |

Ví dụ: `feature/MB01-45-trang-chi-tiet-phong`.

## Commit

Định dạng: `MB01-<số> <loại>: <mô tả ngắn>`

Loại: `feat` (tính năng), `fix` (sửa lỗi), `docs`, `style`, `refactor`, `test`, `chore`.

```
MB01-45 feat: hiển thị gallery ảnh ở trang chi tiết phòng
MB01-45 fix: sửa lỗi ảnh không tải trên mobile #comment đã test Safari
MB01-45 feat: hoàn thiện trang chi tiết phòng #time 2h #done
```

Smart Commit (sau khi cài GitHub for Jira):
- `#comment <nội dung>` thêm bình luận vào issue
- `#time 2h 30m` ghi thời gian làm việc
- `#in-progress`, `#done` chuyển trạng thái (tên phải khớp tên transition trên board)

## Pull request

1. Đẩy nhánh: `git push -u origin feature/MB01-45-trang-chi-tiet-phong`
2. Mở PR vào `development`, tiêu đề bắt đầu bằng mã issue: `MB01-45 Trang chi tiết phòng`
3. Ít nhất 1 thành viên review (Tech Lead cho backend/AI, QA cho phần kiểm thử)
4. Merge bằng *Squash and merge*, xóa nhánh sau khi merge

## Không được commit

File `.env`, khóa API, mật khẩu, thư mục `node_modules/`.
