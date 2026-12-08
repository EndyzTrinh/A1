# Website đặt phòng trực tiếp khách sạn boutique tích hợp chatbot AI

Đồ án môn Quản lý Dự án Công nghệ Thông tin (HUTECH), **Nhóm 8 – SCD**. Khách hàng khảo sát: khách sạn Mộc Lam Boutique Hotel (Quận 1, TP.HCM).

- Thời gian: 16/11/2026 – 10/01/2027, 8 Sprint × 1 tuần, 1.120 giờ công
- Quản lý công việc: [Jira – project MB01](https://trinhhuunam594.atlassian.net/jira/software/c/projects/MB01/boards/5/backlog)
- Quy trình: Scrum + Git Flow (xem [CONTRIBUTING.md](CONTRIBUTING.md))

## Thành viên

| Thành viên | Vai trò | Phụ trách chính |
|---|---|---|
| Trịnh Hữu Nam | Project Manager / Scrum Master | Kế hoạch, tiến độ, rủi ro, báo cáo |
| Nguyễn Tài Vinh | Product Owner / Business Analyst | Khảo sát, đặc tả yêu cầu, backlog |
| Trương Minh Phát | Tech Lead Backend & AI | Kiến trúc, API, CSDL, chatbot AI |
| Đặng Lê Hoàng | UI/UX & Front-end | Thiết kế giao diện, Next.js |
| Huỳnh Văn Việt | QA/QC | Kế hoạch kiểm thử, test case, UAT |

## Công nghệ

| Tầng | Công nghệ |
|---|---|
| Giao diện | Next.js (ReactJS), Tailwind CSS, mobile-first |
| Backend | Node.js (Express), REST API, Swagger/OpenAPI, JWT |
| Dữ liệu | PostgreSQL 16 (+ pgvector), Redis |
| AI | LLM API (Gemini, dự phòng OpenAI), RAG, Function Calling |
| Tích hợp | VNPay & MoMo Sandbox, Email SMTP/Resend |
| Hạ tầng | VPS Ubuntu, Docker Compose, Nginx, SSL Let's Encrypt |

## Cấu trúc thư mục

```
frontend/     Website khách hàng và trang quản trị (Next.js)
backend/      REST API (Node.js/Express)
ai-chatbot/   Trợ lý AI Concierge (RAG, function calling)
database/     Script tạo bảng, migration, dữ liệu mẫu
docs/         Tài liệu dự án, hướng dẫn kết nối Jira
```

## Bắt đầu

```bash
git clone https://github.com/EndyzTrinh/A1.git
cd A1
git checkout development
cp .env.example .env   # điền khóa API của bạn, không commit file .env
docker compose up -d db                       # hoặc tự cài PostgreSQL 16
cd backend && npm install && npm run db:migrate && npm run db:seed && npm run dev
cd frontend && npm install && npm run dev     # terminal khác
```

Chi tiết cách chạy, tài khoản mẫu, danh sách API và cách chạy test: [docs/huong-dan-chay-code.md](docs/huong-dan-chay-code.md). Swagger: http://localhost:4000/api/docs

Thiết lập VS Code (tự cài extension, đặt email Git, đăng nhập GitHub và Jira): [docs/vscode-jira-github.md](docs/vscode-jira-github.md).

## Liên kết Jira ↔ GitHub

Mỗi nhánh, commit và pull request đều ghi mã issue Jira (ví dụ `MB01-42`) để Jira tự hiện nhánh, commit, PR trong issue. Cách cài đặt: [docs/ket-noi-jira-github.md](docs/ket-noi-jira-github.md).
