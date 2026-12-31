# E-Community (BChat) — Mạng Xã Hội & Trò Chuyện Thời Gian Thực

**E-Community (BChat)** là nền tảng mạng xã hội & trò chuyện thời gian thực Fullstack chuẩn Production, tích hợp **News Feed đa phương tiện (chuẩn Threads)**, **Stories 24h (MongoDB TTL)**, **Messenger-Pro (Chat 1-1 & Group Chat RBAC)**, **Gọi Thoại / Video WebRTC P2P + Chia sẻ màn hình**, **Kiểm duyệt ảnh AI (Sightengine)**, **Admin Moderation Dashboard**, **Sentry Observability (BE + FE)** và **Agent Harness + CI/CD**.

- **Production Frontend**: Vercel (`React 19 + TypeScript + Vite + Zustand + SCSS`)
- **Production Backend**: Render (`Node.js 20 + Express 5 + MongoDB Atlas + Socket.IO + Redis Adapter + PeerJS`)
- **Tài liệu tổng hợp & Báo cáo kiểm toán toàn dự án**: [docs/PROJECT-AUDIT-AND-MASTER-REPORT.md](docs/PROJECT-AUDIT-AND-MASTER-REPORT.md) | [docs/SUMMARY.md](docs/SUMMARY.md)

---

## 1. Tech Stack

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (0 `any`, 0 ESLint warnings), Vite 5 (manual vendor chunks + opt-in `@sentry/vite-plugin` hidden sourcemaps), React Router DOM 7, Zustand (11 stores), Axios (silent JWT refresh + instant suspension logout), SCSS Dark Theme (`#1A1A1A` / `#282828` / `#eab308`), Socket.IO Client, PeerJS, `@sentry/react` |
| **Backend** | Node.js 20+, Express 5, Mongoose (MongoDB Atlas — 9 collections, tách `/ecommunity` prod & `/ecommunity_dev` local), Socket.IO + `@socket.io/redis-adapter`, Express PeerJS (upgrade multiplexer), Helmet, `express-rate-limit`, Instant Suspension Guard, Cloudinary Orphan Cleanup, Pino structured logger (`X-Request-Id`), `@sentry/node`, Swagger OpenAPI (82 paths / 12 domains) |
| **Cloud & 3rd-party** | MongoDB Atlas, Redis Cloud, Cloudinary + `sharp` (nén WebP + tự xóa ảnh mồ côi), Sightengine AI Content Moderation, Resend HTTPS API (Port 443) + Brevo fallback, Twilio TURN/STUN, Google Identity Services (OAuth 2.0), Sentry (Free Tier + Source Maps), cron-job.org |
| **Quality & Harness** | ESLint 10 (0 errors, 0 warnings), Prettier 3, Husky + lint-staged, Jest + Supertest + `mongodb-memory-server`, Vitest + Testing Library, Playwright E2E + Responsive `0px` Overflow Gate, GitHub Actions CI (4 jobs), Docker Compose, Graphify Knowledge Graph |

---

## 2. Tính Năng Chính (Phases 1 – 15)

1. **Xác thực & Bảo mật**: Đăng ký xác thực Email OTP (Resend HTTPS 443), Đăng nhập Dual JWT + Refresh Token Rotation (`httpOnly, Secure, SameSite=None`), Google OAuth 2.0, Quên/Đổi mật khẩu (rate-limited), Block/Mute/Report, và **Khóa tài khoản tức thì** (cả HTTP `403 ACCOUNT_SUSPENDED` lẫn Socket.IO `forceDisconnectUser`).
2. **Bảng tin & Tương tác (Threads-grade)**: Tab **Khám phá / Đang theo dõi**, sắp xếp **Mới nhất / Nổi bật (Time-Decay)**, Composite Cursor Pagination (`O(log N)`), Album nhiều ảnh (`loading="lazy" decoding="async"`, Grid + Lightbox) + Video ngắn (`25MB`) + Polls bình chọn atomic + Repost/Quote + Bookmark + `#Hashtag` + `@Mention` + Reply Controls + Nested Comments (3 cấp) + Optimistic UI có rollback.
3. **Stories 24h (MongoDB TTL)**: Đăng tin chữ (gradient), ảnh hoặc video; tự hủy sau 24 giờ bằng MongoDB TTL Index; Fullscreen Viewer (auto-progress, pause/resume đồng bộ cả video, phím tắt), danh sách người xem + emoji cho tác giả, thông báo realtime `story_react` kèm emoji & deep-link mở thẳng tin, tự dọn file Cloudinary khi xóa.
4. **Messenger-Pro & Group Chat**: Hộp thư hợp nhất (Direct 1-1 + Group Chat, lọc Tất cả / Cá nhân / Nhóm), giao diện **2 cột trên Desktop/Zoom** và **Master-Detail kèm nút Quay lại trên Mobile**, tạo nhóm & phân quyền Admin/Member, gửi ảnh/file/voice message, emoji reaction, reply, thu hồi tin nhắn, read receipts realtime, typing indicator (1-1 & nhóm), cột **Liên hệ** Trang chủ lọc bạn bè follow 2 chiều & nhóm.
5. **WebRTC Audio/Video Call**: Gọi thoại & video P2P (PeerJS + Twilio TURN/STUN + upgrade multiplexer không xung đột Socket.IO), chống gọi khi bị chặn, timeout 40s + cuộc gọi nhỡ + lịch sử thời lượng cuộc gọi, chia sẻ màn hình (`replaceTrack`).
6. **Tìm kiếm, Hồ sơ & Quản trị**: Hybrid Search (Users / Posts / Hashtags + Recent Searches), gợi ý bạn chung, Profile Pro (Ghim bài viết, Liên kết MXH, Tích xanh, tự dọn avatar/cover cũ trên Cloudinary), Admin Moderation Dashboard RBAC (`/admin`) với biểu đồ 7 ngày chuẩn UTC.
7. **Observability, CI E2E & Agent Harness**: Sentry Free Tier (BE + FE + opt-in Vite Source Maps) tự lọc PII + truy vết `X-Request-Id`, `/health` & `/health/ready` (`mongodb`, `redis`, `sentry`), kiểm tra kiến trúc cơ học (`≤ 600` dòng/file, strict layering, env & swagger sync, **0 ESLint warnings**), và **GitHub Actions CI `e2e-smoke`** chạy Playwright trên `mongodb-memory-server` kiểm tra luồng chính + cổng `0px` overflow.

---

## 3. Cấu Trúc Dự Án

```text
E-Community/
├─ backend/                 # Express 5 API, Services, Models (9 collections), Socket.IO, Jest tests
├─ frontend/                # React 19 + TS + Vite SPA, 11 Zustand stores, Vitest tests
├─ scripts/harness/         # Mechanical verification checks (syntax, arch, env sync, swagger sync)
├─ scripts/ci/              # Isolated mongodb-memory-server fullstack runner cho CI E2E
├─ e2e/                     # Playwright E2E smoke & responsive 0px-overflow regression suite
├─ docs/                    # Module docs (01–12), ADRs, Runbooks, Plans, Phase 14 & 15 QA Reports
├─ .github/workflows/ci.yml # GitHub Actions CI (harness + backend + frontend + e2e-smoke)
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
npm run verify          # Full gate: harness:check + ESLint (0 warnings) + Jest + Vitest + Vite build
npm run format:check    # Kiểm tra định dạng Prettier
npm run e2e:backend     # Khởi chạy Backend in-memory cô lập cho E2E (không ghi Atlas)
npm run test:e2e        # Playwright smoke & responsive 0px-overflow suite
```

> ⚠️ **Lưu ý an toàn DB**: `backend/.env` local mặc định trỏ vào `/ecommunity_dev` (tách riêng khỏi `/ecommunity` production trên Render). Script `backend/scripts/seed.js` có lớp khóa từ chối seed/reset vào `/ecommunity`. Mọi bộ test tự động & CI E2E đều chạy cô lập hoàn toàn trên `mongodb-memory-server`.

---

## 5. Tài Liệu Tham Khảo Nhanh
- **Báo cáo Kiểm toán & Tổng thể Dự án (Phases 1–15)**: [docs/PROJECT-AUDIT-AND-MASTER-REPORT.md](docs/PROJECT-AUDIT-AND-MASTER-REPORT.md)
- **Báo cáo Phase 15 (Production Hardening, Zero Lint & CI E2E)**: [docs/PHASE-15-GROUP1-2-HARDENING-REPORT.md](docs/PHASE-15-GROUP1-2-HARDENING-REPORT.md)
- **Báo cáo Phase 14 (UI/UX Pro Max & Full-Flow Chrome QA)**: [docs/UI-UX-AND-FULL-FLOW-QA-REPORT.md](docs/UI-UX-AND-FULL-FLOW-QA-REPORT.md)
- **Mục lục tài liệu hệ thống**: [docs/SUMMARY.md](docs/SUMMARY.md)
- **Kiến trúc Agent Harness & Quality Gates**: [docs/10-agent-harness-quality-gates.md](docs/10-agent-harness-quality-gates.md)
- **Hướng dẫn Sentry (BE + FE + Source Maps) & Cron Ping Uptime**: [docs/12-sentry-observability-and-uptime.md](docs/12-sentry-observability-and-uptime.md)
- **Agent Rules & Invariants**: [AGENTS.md](AGENTS.md)
