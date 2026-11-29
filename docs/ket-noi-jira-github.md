# Kết nối GitHub với Jira (project MB01)

Người làm: chủ site Jira (Trịnh Hữu Nam), khoảng 5 phút.

## 1. Cài app GitHub for Jira
1. Vào Jira → **⚙ Apps** → **Explore more apps**, tìm **GitHub for Jira** (của Atlassian) → **Get app**.
2. Mở **Apps → Manage your apps → GitHub for Jira → Get started**.
3. Chọn **GitHub Cloud**, đăng nhập GitHub, chọn tài khoản `EndyzTrinh`.
4. Chọn **Only select repositories → A1** → **Install**.
5. Quay lại Jira, đợi trạng thái đồng bộ (Backfill) báo *Finished*.

## 2. Bật Development panel trên board
Board MB01 → **⚙ Board settings / Features** → bật **Development** (nếu đang tắt). Mỗi issue sẽ có mục *Development* hiện nhánh, commit, PR.

## 3. Mời thành viên vào repo GitHub
GitHub → repo A1 → **Settings → Collaborators → Add people**, mời tài khoản GitHub của 4 bạn còn lại với quyền *Write*.

## 4. Kiểm tra
1. Tạo nhánh từ một issue, ví dụ `feature/MB01-1-khao-sat`.
2. Commit `MB01-1 docs: thêm biên bản khảo sát #comment đã cập nhật`.
3. Đẩy nhánh lên, mở issue MB01-1 trên Jira: mục *Development* phải hiện 1 nhánh, 1 commit và có bình luận mới.

## Lưu ý
- Smart Commit chỉ chạy khi email commit trùng email tài khoản Jira. Đặt bằng `git config user.email "<email Jira của bạn>"`.
- Có thể tạo nhánh thẳng từ Jira: mở issue → *Development* → **Create branch**.
