# E-Community (BChat) — Mạng Xã Hội & Trò Chuyện Thời Gian Thực

**E-Community (BChat)** là nền tảng mạng xã hội & trò chuyện thời gian thực Fullstack chuẩn Production, tích hợp **News Feed đa phương tiện (chuẩn Threads)**, **Stories 24h (MongoDB TTL)**, **Messenger-Pro (Chat 1-1 & Group Chat RBAC)**, **Gọi Thoại / Video WebRTC P2P + Chia sẻ màn hình**, **Kiểm duyệt ảnh AI (Sightengine)**, **Admin Moderation Dashboard**, **Sentry Observability (BE + FE)** và **Agent Harness + CI/CD**.

- **Production Frontend**: Vercel (`React 19 + TypeScript + Vite + Zustand + SCSS`)
- **Production Backend**: Render (`Node.js 20 + Express 5 + MongoDB Atlas + Socket.IO + Redis Adapter + PeerJS`)
- **Tài liệu tổng hợp & Báo cáo kiểm toán toàn dự án**: [docs/PROJECT-AUDIT-AND-MASTER-REPORT.md](docs/PROJECT-AUDIT-AND-MASTER-REPORT.md) | [docs/SUMMARY.md](docs/SUMMARY.md)

---

## 1. Tech Stack

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (0 `any`), Vite 5 (manual vendor chunks), React Router DOM 7, Zustand (11 stores), Axios (silent JWT refresh), SCSS Dark Theme (`#1A1A1A` / `#282828` / `#eab308`), Socket.IO Client, PeerJS, `@sentry/react` |
| **Backend** | Node.js 20+, Express 5, Mongoose (MongoDB Atlas — 9 collections), Socket.IO + `@socket.io/redis-adapter`, Express PeerJS, Helmet, `express-rate-limit`, Pino structured logger (`X-Request-Id`), `@sentry/node`, Swagger OpenAPI (82 paths / 12 domains) |
| **Cloud & 3rd-party** | MongoDB Atlas, Redis Cloud, Cloudinary + `sharp` (nén WebP), Sightengine AI Content Moderation, Resend HTTPS API (Port 443) + Brevo fallback, Twilio TURN/STUN, Google Identity Services (OAuth 2.0), Sentry (Free Tier), cron-job.org |
| **Quality & Harness** | ESLint 9, Prettier 3, Husky + lint-staged, Jest + Supertest + `mongodb-memory-server`, Vitest + Testing Library, Playwright E2E, GitHub Actions CI, Docker Compose |

---

## 2. Tính Năng Chính (Phases 1 – 13)

1. **Xác thực & Bảo mật**: Đăng ký xác thực Email OTP (Resend HTTPS 443), Đăng nhập Dual JWT + Refresh Token Rotation (`httpOnly, Secure, SameSite=None`), Google OAuth 2.0, Quên/Đổi mật khẩu (rate-limited), Block/Mute/Report.
2. **Bảng tin & Tương tác (Threads-grade)**: Tab **Khám phá / Đang theo dõi**, sắp xếp **Mới nhất / Nổi bật (Time-Decay)**, Composite Cursor Pagination (`O(log N)`), Album nhiều ảnh (Grid + Lightbox) + Video ngắn (`25MB`) + Polls bình chọn atomic + Repost/Quote + Bookmark + `#Hashtag` + `@Mention` + Reply Controls + Nested Comments (3 cấp).
3. **Stories 24h (MongoDB TTL)**: Đăng tin chữ (gradient), ảnh hoặc video; tự hủy sau 24 giờ bằng MongoDB TTL Index; Fullscreen Viewer (auto-progress, pause/resume đồng bộ cả video, phím tắt), danh sách người xem + emoji cho tác giả, thông báo realtime `story_react` kèm emoji & deep-link mở thẳng tin.
4. **Messenger-Pro & Group Chat**: Hộp thư hợp nhất (Direct 1-1 + Group Chat, lọc Tất cả / Cá nhân / Nhóm), tạo nhóm & phân quyền Admin/Member (đổi tên/avatar, thêm/xóa thành viên, rời nhóm tự chuyển Admin), gửi ảnh/file/voice message, emoji reaction, reply, thu hồi tin nhắn, read receipts realtime, typing indicator (1-1 & nhóm), cột **Liên hệ** Trang chủ lọc bạn bè follow 2 chiều & nhóm.
5. **WebRTC Audio/Video Call**: Gọi thoại & video P2P (PeerJS + Twilio TURN/STUN), chống gọi khi bị chặn, timeout 40s + cuộc gọi nhỡ + lịch sử thời lượng cuộc gọi, chia sẻ màn hình (`replaceTrack`).
6. **Tìm kiếm, Hồ sơ & Quản trị**: Hybrid Search (Users / Posts / Hashtags + Recent Searches), gợi ý bạn chung, Profile Pro (Ghim bài viết, Liên kết MXH, Tích xanh), Admin Moderation Dashboard RBAC (`/admin`).
7. **Observability & Agent Harness**: Sentry Free Tier (BE + FE) tự lọc PII + truy vết `X-Request-Id`, `/health` & `/health/ready` (`mongodb`, `redis`, `sentry`), kiểm tra kiến trúc cơ học (`≤ 600` dòng/file, strict layering, env & swagger sync).

---

## 3. Cấu Trúc Dự Án

```text
E-Community/
├─ backend/                 # Express 5 API, Services, Models (9 collections), Socket.IO, Jest tests
├─ frontend/                # React 19 + TS + Vite SPA, 11 Zustand stores, Vitest tests
├─ scripts/harness/         # Mechanical verification checks (syntax, arch, env sync, swagger sync)
├─ e2e/                     # Playwright E2E smoke suite
├─ docs/                    # Module docs (01–12), ADRs, Runbooks, Plans, QA & Master Audit Reports
├─ .github/workflows/ci.yml # GitHub Actions CI (harness-invariants + backend-ci + frontend-ci)
├─ docker-compose.yml       # Local MongoDB 7 + Redis 7 stack
└─ AGENTS.md                # Entry-point & invariants for AI coding agents
```

---

## 4. Khởi Chạy Local & Cổng Kiểm Chứng Harness

### 1. Cấu hình biến môi trường
- Copy `backend/.env.example` → `backend/.env` và `frontend/.env.example` → `frontend/.env`, điền các khóa cần thiết (MongoDB, JWT, Cloudinary, Resend, Google OAuth, Sentry tùy chọn).

### 2. Chạy Backend & Frontend
```bash
# Backend (http://localhost:5000 — Swagger tại /api-docs)
cd backend && npm install && npm run dev

# Frontend (http://localhost:3000)
cd frontend && npm install && npm run dev
```

### 3. Lệnh Kiểm Chứng Chuẩn Harness (chạy từ thư mục gốc)
```bash
npm run verify:fast     # BE syntax + architecture invariants + env/swagger sync + FE typecheck
npm run verify          # Full gate: harness:check + ESLint + Jest + Vitest + Vite build
npm run format:check    # Kiểm tra định dạng Prettier
npm run test:e2e        # Playwright smoke tests
```

> ⚠️ **Lưu ý an toàn DB**: Khi `backend/.env` trỏ vào MongoDB Atlas production, tuyệt đối **không** chạy `npm run db:seed` / `db:reset`. Mọi bộ test tự động chạy cô lập hoàn toàn trên `mongodb-memory-server`.

---

## 5. Tài Liệu Tham Khảo Nhanh
- **Báo cáo Kiểm toán & Tổng thể Dự án**: [docs/PROJECT-AUDIT-AND-MASTER-REPORT.md](docs/PROJECT-AUDIT-AND-MASTER-REPORT.md)
- **Mục lục tài liệu hệ thống**: [docs/SUMMARY.md](docs/SUMMARY.md)
- **Kiến trúc Agent Harness & Quality Gates**: [docs/10-agent-harness-quality-gates.md](docs/10-agent-harness-quality-gates.md)
- **Hướng dẫn Sentry & Cron Ping Uptime**: [docs/12-sentry-observability-and-uptime.md](docs/12-sentry-observability-and-uptime.md)
- **Agent Rules & Invariants**: [AGENTS.md](AGENTS.md)
