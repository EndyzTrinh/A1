# Kết nối VS Code với GitHub và Jira (project MB01)

Mỗi thành viên làm một lần trên máy mình, khoảng 10 phút. Script lo phần cài đặt, còn bước đăng nhập tài khoản (OAuth) thì mỗi người phải tự bấm, vì không ai được đăng nhập hộ tài khoản của bạn.

## 1. Chạy script cài đặt (Windows)

1. Tải [`scripts/setup-vscode.ps1`](../scripts/setup-vscode.ps1) về máy (trên GitHub: mở file, bấm nút **Download raw file**).
2. Mở **PowerShell** tại thư mục chứa file, chạy:

   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass -Force
   .\setup-vscode.ps1
   ```

3. Chọn số thứ tự tên mình (1 đến 5). Script sẽ:
   - cài Git và VS Code bằng `winget` nếu máy chưa có;
   - đặt `git user.name` và `git user.email` **trùng email tài khoản Jira**, để Smart Commit (`#comment`, `#time`, `#done`) chạy được;
   - clone repo vào `Documents\A1` và chuyển sang nhánh `development`. Lần đầu, trình duyệt mở trang đăng nhập GitHub: đăng nhập rồi bấm **Authorize Git Credential Manager**;
   - cài các extension trong [`.vscode/extensions.json`](../.vscode/extensions.json);
   - mở VS Code ở thư mục repo.

Muốn clone vào chỗ khác: `.\setup-vscode.ps1 -Folder D:\DoAn\A1`.

Dùng macOS hoặc Linux thì làm tay: cài Git và VS Code, chạy `git config --global user.email "<email Jira>"`, clone repo, mở bằng VS Code rồi bấm **Install All** khi VS Code gợi ý extension.

## 2. Đăng nhập GitHub trong VS Code

1. Bấm biểu tượng **Accounts** (hình người, góc dưới bên trái) → **Sign in with GitHub to use GitHub Pull Requests**.
2. Trình duyệt mở ra, bấm **Continue** → **Authorize Visual-Studio-Code**, rồi cho phép trình duyệt mở lại VS Code.
3. Thanh bên trái có thêm biểu tượng **GitHub**, mở ra thấy danh sách Pull Request của repo `EndyzTrinh/A1`.

Nếu thấy báo không có quyền repo: nhờ Nam mời vào **Settings → Collaborators** của repo với quyền *Write*, rồi chấp nhận lời mời trong email.

## 3. Đăng nhập Jira trong VS Code

1. Thanh bên trái → biểu tượng **Atlassian** (chữ A xanh). Nếu không thấy: `Ctrl+Shift+P` → gõ `Atlassian: Open Settings`.
2. Ở mục **Jira**, chọn **Login to Jira Cloud** (Authenticate) → trình duyệt mở trang Atlassian.
3. Đăng nhập bằng email Jira của bạn, chọn site **trinhhuunam594.atlassian.net** → **Accept**.
4. Quay lại VS Code, khung **Jira Issues** hiện các issue MB01 được giao cho bạn.

Thêm bộ lọc theo sprint (tuỳ chọn): **Atlassian Settings → Jira → Jira Issue Filters → Add filter**, dán JQL:

```
project = MB01 AND sprint in openSprints() AND assignee = currentUser() ORDER BY priority DESC
```

## 4. Làm một issue từ đầu đến cuối trong VS Code

1. Ở khung **Jira Issues**, bấm vào issue, ví dụ `MB01-45` → **Start work**.
2. Trong hộp Start work:
   - chọn **Transition** sang *In Progress*;
   - **Repository**: `A1`, **Source branch**: `development`;
   - **Branch prefix**: `feature` (sửa lỗi thì `bugfix`). Tên nhánh tự thành `feature/MB01-45-<tom-tat>`, rút gọn phần tóm tắt nếu dài, bỏ dấu tiếng Việt;
   - bấm **Start**. VS Code tạo nhánh, checkout và đẩy lên GitHub.
3. Code, rồi commit ở tab **Source Control** (`Ctrl+Shift+G`), message theo [CONTRIBUTING.md](../CONTRIBUTING.md):

   ```
   MB01-45 feat: hiển thị gallery ảnh ở trang chi tiết phòng #time 2h
   ```

4. Bấm **Sync Changes** để đẩy lên.
5. Mở khung **GitHub Pull Requests** → **Create Pull Request**: base `development`, tiêu đề `MB01-45 Trang chi tiết phòng`, chọn người review.
6. Review và merge ngay trong VS Code (mặc định *Squash and merge*). Trên Jira, mục *Development* của issue hiện nhánh, commit và PR.

## 5. Cấu hình có sẵn trong repo

- [`.vscode/extensions.json`](../.vscode/extensions.json): VS Code tự gợi ý cài khi mở repo.
  - `atlassian.atlascode`: Jira (xem, tạo, chuyển trạng thái issue, Start work)
  - `github.vscode-pull-request-github`: tạo và review PR
  - `eamodio.gitlens`: xem lịch sử, ai sửa dòng nào
  - gói tiếng Việt, ESLint, Prettier, Tailwind CSS, REST Client, Docker
- [`.vscode/settings.json`](../.vscode/settings.json):
  - tự `fetch`;
  - chặn commit thẳng vào `main` và `development`;
  - PR mặc định *Squash*;
  - tắt phần Bitbucket của extension Atlassian;
  - mẫu tên nhánh `prefix/MB01-xx-tom-tat`;
  - format khi lưu.

## Lỗi hay gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `code` không nhận lệnh | Mở lại PowerShell sau khi cài VS Code, hoặc trong VS Code: `Ctrl+Shift+P` → *Shell Command: Install 'code' command in PATH* |
| Script bị chặn "running scripts is disabled" | Chạy lại dòng `Set-ExecutionPolicy -Scope Process Bypass -Force` trong cùng cửa sổ |
| Commit không hiện trên Jira | Kiểm tra `git config user.email` trùng email Jira, và message có mã `MB01-xx` |
| Smart Commit `#done` không chạy | Tên transition trên board phải đúng là *Done*, email commit phải trùng email Jira |
| Start work không thấy repo | Mở đúng thư mục repo A1 trong VS Code (File → Open Folder) |
