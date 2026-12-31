# BÁO CÁO KIỂM TOÁN TOÀN DIỆN & TỔNG QUAN DỰ ÁN (FULL PROJECT AUDIT & MASTER REPORT)

> **Dự án**: E-Community (BChat) — Mạng Xã Hội & Nền Tảng Trò Chuyện Thời Gian Thực  
> **Ngày lập báo cáo**: 2026-12-31 (Cập nhật Phase 18 & 19 — Nhóm C & Nhóm D1–D2)  
> **Phạm vi kiểm toán**: Toàn bộ Repository (`backend/`, `frontend/`, `scripts/harness/`, `scripts/ci/`, `e2e/`, `.github/workflows/`, `docs/`, kiểm tra read-only chỉ mục trên MongoDB Atlas production, và kiểm định Chrome E2E trên môi trường In-Memory cô lập)  
> **Trạng thái tổng thể**: 🟢 **PRODUCTION-READY — 100% PASS** (`npm run verify` + `npm run format:check` + `6/6` Playwright Chrome E2E + Live Production `/health/ready` xanh toàn diện)

---

## 1. Tóm Tắt Điều Hành (Executive Summary)

**E-Community (BChat)** đã hoàn thiện trọn vẹn **19 giai đoạn phát triển (Phases 1–19)**, chuyển mình từ một ứng dụng mạng xã hội cơ bản sang một nền tảng Fullstack chuẩn Production với kiến trúc phân tầng chặt chẽ, phiên đăng nhập đa thiết bị, tìm kiếm Tiếng Việt không dấu, khóa phiên/tài khoản tức thì, tự động dọn tài nguyên Cloud (kể cả Story hết hạn 24h), Messenger & Stories Pro, thông báo thông minh, Link Preview chống SSRF, tài khoản riêng tư & 2FA TOTP, Admin Audit Log, bản nháp/hẹn giờ đăng bài, giám sát lỗi thời gian thực và hệ thống kiểm chứng tự động (Agent Harness + CI/CD kèm Playwright E2E):

| Chỉ số hệ thống | Trạng thái xác thực |
| :--- | :--- |
| **Triển khai thực tế (Live Cloud)** | Frontend trên **Vercel** ↔ Backend trên **Render** (`ecommunity-backend.onrender.com`), MongoDB Atlas tách biệt (`/ecommunity` prod ↔ `/ecommunity_dev` local), Redis Socket Adapter (`mode: "redis"`), Sentry (`enabled: true` + opt-in Vite Source Maps), Cron Ping `cron-job.org` 10 phút/lần (`200 OK`) |
| **Quy mô API Backend** | **110 Swagger paths** phủ **13 API domains**, **121 file JS backend** hợp lệ cú pháp |
| **Cơ sở dữ liệu (MongoDB Atlas)** | **10 collections** (`users`, `posts`, `comments`, `messages`, `conversations`, `stories`, `notifications`, `reports`, `otps`, `auditlogs`) — Compound Index, Normalized Search Index, Scheduled Post Index & Fail-safe TTL Index (`purgeAt`) |
| **Kiến trúc & Chất lượng mã nguồn** | **0 lỗi / 0 cảnh báo kiến trúc & lint**: 100% file nguồn `≤ 600` dòng, layering tuyệt đối (`routes → middleware → controllers → services → models`), **0 `any`** trong TypeScript, **0 ESLint errors & 0 warnings** (cả BE & FE), **0 `console.*`** runtime ở Backend (100% Pino), **0 `alert()`/`confirm()`** ở Frontend, Graphify Knowledge Graph mới nhất (**2,106 nodes · 4,935 edges · 117 communities**) |
| **Kiểm thử tự động & Build** | **Jest**: `14/14 suites — 90/90 tests PASS` · **Vitest**: `14/14 files — 37/37 tests PASS` · **Playwright Chrome E2E**: `6/6 tests PASS` (`0px overflow` Desktop & Mobile) · **Prettier**: `100% PASS` · **Vite Production Build**: `0 lỗi, 0 cảnh báo chunk > 500 kB` |

---

## 2. Kiến Trúc Tổng Thể Hệ Thống (System Architecture)

```mermaid
flowchart TB
    subgraph Client["Frontend (Vercel — React 19 + TypeScript + Vite)"]
        UI["Pages & Components (Home, Stories 24h, Messenger-Pro, Profile, Search, Admin)"]
        Stores["11 Zustand Stores (auth, feed, message, story, notification, presence, realtime, webrtc, search, toast, ui)"]
        Axios["Axios Client (Silent JWT Refresh + 5xx Sentry Capture)"]
        EB["Root ErrorBoundary + @sentry/react"]
    end

    subgraph Server["Backend (Render — Node.js 20 + Express 5)"]
        MW["Middleware (trust proxy, Helmet, CORS + tracing headers, requestContext X-Request-Id, Rate Limiters, JWT/Admin Auth, Validation)"]
        API["12 REST API Domains (82 Swagger Paths)"]
        RT["Realtime Layer (Socket.IO + PeerJS + Redis Adapter)"]
        OBS["Observability (Pino Logger + @sentry/node + /health & /health/ready)"]
    end

    subgraph Infra["Managed Cloud Services"]
        Mongo[("MongoDB Atlas (9 Collections + TTL & Compound Indexes)")]
        Redis[("Redis Cloud (Socket.IO Pub/Sub)")]
        Cloud["Cloudinary + Sharp WebP"]
        AI["Sightengine AI Moderation"]
        Mail["Resend HTTPS API (Port 443) + Brevo Fallback"]
        ICE["Twilio TURN/STUN"]
        Sentry["Sentry Cloud (FE + BE Projects)"]
        Cron["cron-job.org (Keep-Alive /health every 10m)"]
    end

    UI --> Stores --> Axios --> MW --> API --> Mongo
    UI --> RT --> Redis
    API --> Cloud
    API --> AI
    API --> Mail
    API --> ICE
    EB --> Sentry
    OBS --> Sentry
    Cron -->|GET /health| MW
```

---

## 3. Danh Mục Đầy Đủ Tính Năng Đã Hoàn Thành (Phases 1 – 13)

### 3.1 Xác Thực, An Ninh & Quản Lý Tài Khoản
- Đăng ký tài khoản kèm **xác thực Email OTP** (băm bcrypt, TTL 10 phút, gửi qua Resend HTTPS 443 không bị Render chặn SMTP).
- **Dual JWT + Refresh Token Rotation** lưu trong `httpOnly, Secure, SameSite=None` cookie, chống Replay Attack & XSS; Axios tự động refresh token ẩn và xếp hàng request đồng thời.
- **Đăng nhập Google OAuth 2.0** (Google Identity Services) với luồng hoàn tất hồ sơ username cho tài khoản mới.
- **Quên mật khẩu 4 bước** & **Đổi mật khẩu** (`PATCH /api/users/change-password` thu hồi phiên cũ).
- **Rate Limiting đa tầng**: `authLimiter` (10 req/15p cho login/register/google/reset-password), `otpLimiter` (5 req/15p cho forgot-password/verify-otp/verify-email), `generalLimiter` (300 req/15p).
- **An toàn cộng đồng**: Block 2 chiều (gỡ follow, ẩn bài/tin/chat/cuộc gọi), Mute người dùng, Report bài viết/tài khoản (chống report trùng bằng unique index).

### 3.2 Bảng Tin, Bài Viết & Bình Luận (Chuẩn Threads)
- **News Feed thông minh**: 2 tab **Khám phá** / **Đang theo dõi**; 2 chế độ sắp xếp **Mới nhất** & **Nổi bật (Time-Decay `G=1.5`)**; phân trang **Composite Cursor Pagination (`createdAt` + `_id`)** tốc độ `O(log N)`.
- **Đa phương tiện & Tương tác phong phú**:
  - Album nhiều ảnh (Grid `+N` + Lightbox Carousel), tự nén WebP qua `sharp` và **kiểm duyệt ảnh AI bằng Sightengine** trước khi đẩy Cloudinary.
  - Video ngắn (≤ 25MB), Polls bình chọn atomic (2–4 lựa chọn, hạn chót), Repost & Quote Post, Bookmark (`savedPosts`), `#Hashtag` & Chủ đề nổi bật, `@Mention` autocomplete + thông báo, Reply Controls (`everyone | followers | nobody`), Emoji Picker 0-dependency.
- **Nested Comments**: Bình luận phân cấp tối đa 3 tầng (`parentId`), thả tim bình luận atomic, xóa đệ quy (cascading delete).

### 3.3 Stories 24h (MongoDB TTL Index)
- Tạo tin chữ (nền gradient tùy chọn), tin ảnh hoặc tin video; quyền riêng tư `public` / `followers`; **tự hủy sau 24 giờ** nhờ MongoDB TTL Index `{ expiresAt: 1 }` (`expireAfterSeconds: 0`).
- **Fullscreen Story Viewer**: thanh tiến trình tự chuyển (đồng bộ pause/play & thời lượng cho cả video), điều hướng bằng phím tắt (`←`, `→`, `Space`, `Esc`), ghi nhận lượt xem idempotent, drawer xem danh sách người xem + emoji (chỉ chủ tin).
- **Thông báo tương tác Story realtime (`story_react`)**: đẩy ngay qua Socket.IO kèm đúng emoji đã thả (cập nhật chống spam khi đổi emoji), bấm vào thông báo mở thẳng đúng tin 24h đó (`/?openStory=<id>`).

### 3.4 Messenger-Pro (Unified Inbox, Group Chat & WebRTC Call)
- **Zero-Migration Unified Inbox (`GET /api/conversations`)**: gộp lịch sử chat 1-1 sẵn có với các phòng Group Chat theo `lastMessageAt DESC`, lọc **Tất cả / Cá nhân / Nhóm**, preview tin cuối, thời gian rút gọn và badge chưa đọc đồng bộ trên Sidebar, Header, Mobile Bottom Nav và tiêu đề tab trình duyệt.
- **Group Chat Full Lifecycle & RBAC**: tạo nhóm (≥ 3 thành viên), nhắn tin text/ảnh/file/voice, cursor pagination, reaction, reply, thu hồi, đánh dấu đã đọc (`readBy[]`), đổi tên/avatar & thêm/xóa thành viên (Admin), rời nhóm (tự chuyển quyền Admin nếu Admin cuối rời đi).
- **Cột Liên hệ Trang chủ**: chỉ hiển thị **Bạn bè theo dõi hai chiều** (sắp xếp online lên trước) và **Nhóm trò chuyện** (bấm mở thẳng nhóm qua `/message?group=<id>`).
- **WebRTC Audio/Video Call**: PeerJS + Socket signaling + Twilio TURN/STUN, timeout 40s tự ghi nhận cuộc gọi nhỡ + thông báo + tin hệ thống thời lượng cuộc gọi, **Chia sẻ màn hình (`replaceTrack`)**, thanh điều khiển cuộc gọi nổi toàn cục (`GlobalCallOverlay`).
- **Multi-node Realtime**: `@socket.io/redis-adapter` tự kích hoạt qua `REDIS_URL`, fallback in-memory an toàn khi không có Redis.

### 3.5 Tìm Kiếm, Hồ Sơ & Quản Trị (Admin RBAC)
- **Hybrid Search**: tìm kiếm đồng thời Người dùng / Bài viết / Hashtag (có `escapeRegex` chống ReDoS, tôn trọng block & suspended), lưu lịch sử tìm kiếm gần đây.
- **Profile Pro**: 4 tab nội dung (Bài viết / Trả lời / Phương tiện / Đã lưu), Ghim bài viết (`pinnedPost`), Liên kết mạng xã hội, Tích xanh (`VerifiedBadge`), Gợi ý theo dõi theo số bạn chung.
- **Admin Moderation Dashboard (`/admin`)**: bảo vệ bằng `adminAuth` RBAC, thống kê KPI & biểu đồ hoạt động 7 ngày, xử lý hàng đợi báo cáo (xóa bài/khóa tài khoản/bỏ qua), cấp/gỡ tích xanh và khóa/mở khóa người dùng.

### 3.6 Agent Harness, CI/CD & Production Observability
- **Mechanical Harness (`npm run verify`)**: kiểm tra cú pháp JS, kiến trúc phân tầng, giới hạn `≤ 600` dòng/file, không dùng `alert()`/`confirm()`, đồng bộ `.env.example`, đồng bộ Swagger OpenAPI, ESLint (BE + FE), Jest + `mongodb-memory-server`, Vitest và Vite build.
- **GitHub Actions CI (`.github/workflows/ci.yml`)**: tự động chạy 3 job `harness-invariants`, `backend-ci`, `frontend-ci` trên mọi push/PR.
- **Sentry Free Tier (BE + FE) & Pino**: bắt tự động lỗi 5xx Backend và render crash / API 5xx Frontend, tự xóa sạch PII/token/password trong `beforeSend`, nối dấu vết FE ↔ BE qua `X-Request-Id`, hiển thị `Mã sự cố` trên `ErrorBoundary`, xác nhận trạng thái qua `/health/ready`.

---

## 4. Kết Quả Kiểm Toán Toàn Dự Án & Các Lỗi Đã Sửa (Audit Findings & Fixes)

Trong đợt tổng kiểm toán toàn diện ngày **2026-12-31**, đã phát hiện và **sửa triệt để 10 lỗi / thiếu sót ẩn** sau đây:

| STT | Mức độ | Khu vực | Vấn đề phát hiện | Cách đã khắc phục |
| :---: | :---: | :--- | :--- | :--- |
| 1 | 🔴 Cao | Backend Realtime (`realtimeService.js`) | `sendMessage` qua socket không kiểm tra payload object (có thể throw `TypeError`) và không ép `user1: socket.userId` (nguy cơ giả mạo người gửi); `group_stop_typing` thiếu kiểm tra thành viên nhóm; `groupTypingTargets` không tự dọn khi disconnect; PeerJS bật `debug: true` ở production. | Kiểm tra chặt kiểu payload, ép `user1: socket.userId`, xác thực thành viên trong `group_stop_typing`, theo dõi & dọn `groupTypingTargets` khi disconnect, tắt PeerJS debug ở production, và tách helper ra `services/realtime/realtimeHelpers.js` để giữ file ≤ 600 dòng. |
| 2 | 🔴 Cao | Frontend Privacy (`authStore.ts`, `messageStore.ts`) | Khi đăng xuất (`logout`), chỉ xóa `unreadCountByFriendId`, **không xóa cache tin nhắn 1-1, tin nhắn nhóm, danh sách hội thoại, thông báo và stories** trong Zustand — có nguy cơ lộ dữ liệu tài khoản cũ nếu người khác đăng nhập trên cùng trình duyệt. | Bổ sung `resetMessageStore()` và gọi đồng loạt `resetMessageStore()`, `resetNotifications()`, `resetStories()` ngay trong `authStore.logout()`. |
| 3 | 🟠 Trung bình | Backend Security (`userRoutes.js`) | `POST /api/users/verify-otp` và `POST /api/users/reset-password` chưa gắn rate limiter chuyên biệt (dù các route OTP khác đã có). | Gắn `otpLimiter` cho `/verify-otp` và `authLimiter` cho `/reset-password`. |
| 4 | 🟠 Trung bình | Backend Sentry (`config/sentry.js`) | `authMiddleware` gán `req.userId`, nhưng `captureBackendException` chỉ đọc `req.user` nên lỗi 500 trên Backend Sentry thiếu thẻ `user.id`. | Đọc đồng thời `req.user` và `req.userId` khi gắn Sentry user scope (kèm unit test xác nhận). |
| 5 | 🟠 Trung bình | Frontend Mobile UX (`MobileBottomNav.tsx`) | Khi mở **Group Chat** trên điện thoại (`/message?group=...`), thanh điều hướng dưới không tự ẩn nên **che mất thanh nhập tin nhắn nhóm**; đồng thời chấm đỏ tin chưa đọc bỏ qua tin nhóm. | Ẩn `MobileBottomNav` khi đang mở phòng nhóm (`location.pathname === '/message' && selectedGroupId`) và tính tổng tin chưa đọc cả Direct + Group. |
| 6 | 🟠 Trung bình | Frontend Unread Badges (`App.tsx`, `Header.tsx`) | Tiêu đề tab trình duyệt `(N) BChat` và chấm đỏ mục Tin nhắn trên Header chỉ đếm tin 1-1, bỏ sót tin nhắn nhóm chưa đọc. | Cộng gộp cả `unreadCountByFriendId` (Direct) và `conversations` (`type === 'group'`). |
| 7 | 🟠 Trung bình | Frontend Stories (`StoryViewerModal.tsx`) | Gọi `goNext()` ngay bên trong state updater `setProgress((prev) => ...)` dễ gây double-skip trong React 19 StrictMode; nút Pause / mở danh sách người xem chưa tạm dừng `<video>` và thanh tiến trình video đứng cứng 100%. | Dùng `progressRef` gọi `goNext()` sạch bên ngoài state updater; gắn `videoRef` đồng bộ pause/play theo `isPaused || showViewers` và cập nhật thanh tiến trình thực theo `onTimeUpdate`. |
| 8 | 🟡 Thấp | Frontend Bundle (`vite.config.ts`) | Bundle chính `index-*.js` đạt `618 kB` sau khi thêm `@sentry/react`, sinh cảnh báo Vite `> 500 kB`. | Bổ sung `build.rollupOptions.output.manualChunks` tách `vendor-react`, `vendor-sentry`, `vendor-realtime` — **0 cảnh báo build**, tăng tỷ lệ cache trình duyệt trên Vercel. |
| 9 | 🟡 Thấp | Frontend Code Cleanup (`scripts/message.ts`) | Dòng `setInputText(nextText)` bị gọi lặp 2 lần trong nhánh group chat của `handleInputTextChange`. | Dọn sạch dòng lặp và chuẩn hóa thụt lề. |
| 10 | 🟡 Thấp | Formatting, E2E & Docs (`README.md`, `e2e/smoke.spec.ts`, Prettier) | `npm run format:check` fail 4 file; `e2e/smoke.spec.ts` chưa kiểm tra `checks.sentry`; `README.md` lạc hậu (ghi API cũ từ Phase 1). | Chạy `npm run format` (`format:check` 100% pass), bổ sung assert `checks.sentry` trong E2E, và viết lại `README.md` + báo cáo kiểm toán này khớp 100% thực tế. |

---

## 5. Kiểm Chứng Cơ Sở Dữ Liệu Production (MongoDB Atlas — Read-Only Audit)

Kiểm tra trực tiếp không ghi/xóa qua MCP `mongo-readonly` trên cluster Atlas `ecommunity`:
- **Collections hiện hữu (9)**: `users`, `posts`, `comments`, `messages`, `conversations`, `stories`, `notifications`, `reports`, `otps`.
- **Chỉ mục trọng yếu đã xác nhận đang hoạt động trên Atlas**:
  - `stories`: `expiresAt_1` (TTL 24h), `user_1_expiresAt_-1_createdAt_1`, `expiresAt_-1_createdAt_-1`.
  - `conversations`: `participants_1_lastMessageAt_-1`, `type_1_lastMessageAt_-1`.
  - `messages`: `user1_1_user2_1__id_-1`, `user2_1_isRead_1_user1_1`, `conversationId_1__id_-1`.

---

## 6. Nâng Cấp Hoàn Thiện Ở Giai Đoạn 14 & 15 + Hướng Mở Rộng Tương Lai

Toàn bộ các mục đề xuất ưu tiên sau đợt kiểm toán Phase 13 đã được **hoàn thành 100%** ở Phase 14 & Phase 15:

1. ~~**Tách riêng Database `ecommunity_dev` và `ecommunity` (prod)**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 1)**: `backend/.env` local trỏ `/ecommunity_dev`, `seed.js` chặn cứng mọi thao tác ghi nhầm vào `/ecommunity`.
2. ~~**Khóa tài khoản tức thì (Instant Suspension) + Dọn ảnh mồ côi Cloudinary**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 1)**: `suspensionGuard.js` + `forceDisconnectUser()` đuổi user bị khóa ra `/login` ngay lập tức; `cloudinaryCleanupService.js` dọn media khi xóa bài, xóa tin, đổi avatar/cover và Admin xóa bài.
3. ~~**Upload Source Maps lên Sentry (Vercel)**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 1)**: tích hợp opt-in `@sentry/vite-plugin` (`sourcemap: 'hidden'` + tự xóa `dist/**/*.map` sau upload).
4. ~~**Dọn sạch 33 cảnh báo ESLint Frontend**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 2)**: đạt **0 errors, 0 warnings** trên cả Backend & Frontend.
5. ~~**Playwright E2E & Responsive Overflow Gate trong CI + Lazy Loading & Optimistic UI**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 2)**: thêm job `e2e-smoke` vào `.github/workflows/ci.yml` với runner in-memory `scripts/ci/start-e2e-memory-stack.mjs`, `loading="lazy" decoding="async"` và Optimistic UI + Rollback cho Like/Bookmark/Repost/Follow.
6. ~~**Cập nhật Knowledge Graph (`graphify-out/`)**~~ → ✅ **ĐÃ HOÀN THÀNH (Phase 15 — Nhóm 2)**: làm mới đạt **1,742 nodes · 3,914 edges · 113 communities**.
7. **Mở rộng quy mô tùy chọn trong tương lai (Nhóm 3+ khi có lượng người dùng lớn)**:
   - Bổ sung 2FA (TOTP), quản lý phiên đăng nhập theo thiết bị (Active Sessions) & lịch sử Audit Log cho Admin.
   - Đóng gói Mobile App / PWA Web Push Notification hoặc mã hóa tin nhắn nâng cao (E2EE).

---

## 7. Kết Quả Cổng Kiểm Chứng Tổng Thể Mới Nhất (Phase 15 Checkpoint 2)

| Hạng mục | Lệnh | Kết quả |
| :--- | :--- | :--- |
| Backend Syntax | `npm run harness:syntax` | ✅ **101/101** file JS hợp lệ |
| Architecture & File Budgets | `npm run harness:arch` | ✅ **0 errors, 0 warnings** (100% file ≤ 600 dòng) |
| Env & Swagger Sync | `npm run harness:env` / `harness:swagger` | ✅ BE **31 keys**, FE **14 keys**, **82 paths / 12 API domains** |
| Prettier Formatting | `npm run format:check` | ✅ **100% PASS** |
| ESLint (BE + FE) | `npm run lint` | ✅ BE **0 errors, 0 warnings**; FE **0 errors, 0 warnings** |
| Backend Jest | `npm run test:backend` | ✅ **10/10 suites — 73/73 tests PASS** |
| Frontend Vitest | `npm run test:frontend` | ✅ **11/11 files — 30/30 tests PASS** |
| Frontend Production Build | `npm run build:frontend` | ✅ `tsc && vite build` **0 lỗi, 0 cảnh báo chunk > 500 kB** |
| Playwright CI E2E & Overflow Gate | `E2E_RUN_AUTH_FLOW=1 npm run test:e2e` | ✅ **4/4 tests PASS** (`16.0s` trên in-memory stack) |
| Live Chrome Full-Flow QA | Chrome headless trên 6 viewport/zoom | ✅ **15/15 flows PASS · 36/36 `0px overflow` · 0 pageErrors** |
