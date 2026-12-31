# BÁO CÁO TỔNG QUAN HỆ THỐNG & ĐÁNH GIÁ CHỨC NĂNG (SYSTEM SUMMARY & ARCHITECTURE AUDIT)

> **Dự án**: E-Community (BChat) - Mạng Xã Hội & Nền Tảng Trò Chuyện Trực Tuyến  
> **Tác giả**: Senior Fullstack Developer / Solutions Architect  
> **Cập nhật gần nhất**: 2026-12-31  
> **Thư mục tài liệu**: [d:/Project/E-Community/docs/](file:///d:/Project/E-Community/docs/)  

---

## 1. TỔNG QUAN DỰ ÁN & KIẾN TRÚC TỔNG THỂ (EXECUTIVE SUMMARY)

Dự án **E-Community (BChat)** được xây dựng theo mô hình **Modern Fullstack Single-Page Application (SPA)** kết hợp truyền thông thời gian thực song song:
* **Frontend**: React 19, TypeScript, Vite, Sass (SCSS) với hệ thống quản lý trạng thái tập trung **Zustand** (11 Stores độc lập, bao gồm `storyStore` và `messageStore` mở rộng cho Group Chat), giao diện chuẩn UI/UX Pro Max hỗ trợ Dark Theme (`#1A1A1A` / `#282828` / `#eab308`).
* **Backend**: Node.js, Express.js RESTful API, MongoDB Mongoose ODM, Swagger OpenAPI documentation.
* **Email & Cloud Security**: Tích hợp **Resend HTTPS API (Port 443)** gửi mã xác minh OTP siêu tốc cho môi trường Render Cloud, kết hợp **Rate Limiting** (`express-rate-limit`) chống brute-force và spam.
* **Realtime Communication**: **Socket.io** (Chat 1-1, Presence Online/Offline, Notification Push) & **Express PeerJS + Twilio TURN/STUN** (Cuộc gọi thoại & video WebRTC P2P).
* **AI & Security Services**: **Sightengine AI API** tự động kiểm duyệt hình ảnh tải lên trước khi đưa vào hệ thống.
* **Architecture Knowledge Graph**: Đã tích hợp **Graphify** phân tích cấu trúc mã nguồn toàn vẹn (**2,106 nodes, 4,935 edges, 117 communities**).

---

## 2. DANH MỤC TÀI LIỆU CHI TIẾT THEO TỪNG CHỨC NĂNG (DOCUMENT INDEX)

Tất cả các mô-đun chức năng và dịch vụ cốt lõi đã được kiểm tra chi tiết và lưu tại thư mục [docs/](file:///d:/Project/E-Community/docs/):

| STT | Tài Liệu Mô-đun | Tóm Tắt Nội Dung | Trạng Thái |
| :---: | :--- | :--- | :---: |
| 01 | [01-auth-user-management.md](file:///d:/Project/E-Community/docs/01-auth-user-management.md) | Đăng ký, Đăng nhập, Dual JWT, Quên mật khẩu OTP Email qua Resend, Rate Limiting, Trang cá nhân, Follow/Unfollow. | 🟢 Hoàn thiện 100% |
| 02 | [02-post-feed-system.md](file:///d:/Project/E-Community/docs/02-post-feed-system.md) | Đăng bài viết Album nhiều ảnh (Grid + Lightbox), Emoji Picker, Tab Following Feed & Cursor Pagination, Sightengine AI Moderation. | 🟢 Hoàn thiện 100% |
| 03 | [03-comment-system.md](file:///d:/Project/E-Community/docs/03-comment-system.md) | Bình luận bài viết, Thả tim bình luận, Xóa bình luận, **Nested Replies (Reply to Comment)**. | 🟢 Hoàn thiện 85% |
| 04 | [04-realtime-messaging.md](file:///d:/Project/E-Community/docs/04-realtime-messaging.md) | Nhắn tin 1-1, Đính kèm Ảnh/File, Emoji Picker, Typing Indicator, Trạng thái Online/Offline, Lịch sử hội thoại. | 🟢 Hoàn thiện 95% |
| 05 | [05-webrtc-audio-video-call.md](file:///d:/Project/E-Community/docs/05-webrtc-audio-video-call.md) | Gọi thoại & Video call WebRTC P2P, Timeout 40s + Cuộc gọi nhỡ, Chia sẻ màn hình (Screen Sharing), Twilio TURN/STUN. | 🟢 Hoàn thiện 95% |
| 06 | [06-notification-system.md](file:///d:/Project/E-Community/docs/06-notification-system.md) | Thông báo thông minh (Gom nhóm 24h, Bộ lọc Tất cả/Chưa đọc/Nhắc đến, 6 tùy chọn bật/tắt, Group events & Follow Requests) lưu DB & Push Socket. | 🟢 Hoàn thiện 100% |
| 07 | [07-search-discovery.md](file:///d:/Project/E-Community/docs/07-search-discovery.md) | Tìm kiếm toàn cục Người dùng và Bài viết, Lọc kết quả, Debounce tìm kiếm. | 🟡 Hoàn thiện 70% |
| 08 | [08-upload-media-storage.md](file:///d:/Project/E-Community/docs/08-upload-media-storage.md) | Multer Memory Storage, Upload Cloudinary Cloud Storage. | 🟢 Hoàn thiện 85% |
| 09 | [09-system-architecture-devops.md](file:///d:/Project/E-Community/docs/09-system-architecture-devops.md) | Swagger Docs, Global Error Handler, CORS Policy, Zustand Stores, SCSS Design, Graphify Knowledge Graph. | 🟢 Hoàn thiện 85% |
| 10 | [GROUP3-QA-REPORT.md](file:///d:/Project/E-Community/docs/GROUP3-QA-REPORT.md) | Báo cáo QA chi tiết Nhóm 3 (Chat Media/Video, Typing Indicator, Call Timeout 40s, Screen Sharing). | 🟢 Hoàn thiện 100% |
| 11 | [ROADMAP-PHASE-5-TO-8.md](file:///d:/Project/E-Community/docs/ROADMAP-PHASE-5-TO-8.md) | **Lộ trình & Checklist theo dõi tiến độ Giai đoạn 5–8** (So sánh chuẩn Threads — 14 Tasks P0→P3). | 🟢 14/14 (100% Hoàn thành!) |
| 12 | [PHASE5-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE5-QA-REPORT.md) | **Báo cáo Kỹ thuật & Kiểm thử QA Giai đoạn 5** (5.1–5.4 + 3 bug ẩn đã phát hiện & sửa). | 🟢 Hoàn thiện 100% |
| 13 | [PHASE-9-TO-11-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-9-TO-11-REPORT.md) | **Báo cáo Kỹ thuật & QA Giai đoạn 9–11 (Mức 1 & Mức 2)** — Hybrid Search, Chat Pro + Voice Message, Profile Pro, Admin RBAC Dashboard (`52/52` Jest pass). | 🟢 Hoàn thiện 100% |
| 14 | [10-agent-harness-quality-gates.md](file:///d:/Project/E-Community/docs/10-agent-harness-quality-gates.md) | **Agent Harness & Quality Gates** — `AGENTS.md`, ADRs, Runbooks, Mechanical Invariant Checks, ESLint/Prettier/Husky, MongoDB Memory Server, Vitest, Playwright E2E, Docker Compose, Seed DB & Pino Request ID. | 🟢 Hoàn thiện 100% |
| 15 | [11-stories-24h-and-group-chat.md](file:///d:/Project/E-Community/docs/11-stories-24h-and-group-chat.md) | **Messenger-Pro Group Chat & Stories 24h (Phase 12)** — Unified Inbox (Direct + Group), Group Chat RBAC & Socket.IO, Stories 24h với MongoDB TTL Index, Viewer List & Fullscreen Viewer. | 🟢 Hoàn thiện 100% |
| 16 | [PHASE-12-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-12-QA-REPORT.md) | **Báo cáo Kỹ thuật & QA Giai đoạn 12** — Nghiệm thu toàn diện Group Chat + Stories 24h (`64/64` Jest pass, `25/25` Vitest pass, 0 errors/warnings kiến trúc). | 🟢 Hoàn thiện 100% |
| 17 | [12-sentry-observability-and-uptime.md](file:///d:/Project/E-Community/docs/12-sentry-observability-and-uptime.md) | **Sentry Observability (FE + BE Free Tier) & Uptime Cron Guide (Phase 13)** — `@sentry/node`, `@sentry/react`, PII Scrubbing, Truy vết `X-Request-Id`, CORS tracing headers & hướng dẫn cài Cron Ping trên web. | 🟢 Hoàn thiện 100% |
| 18 | [PHASE-13-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-13-QA-REPORT.md) | **Báo cáo Kỹ thuật & QA Giai đoạn 13** — Nghiệm thu tích hợp Sentry FE + BE (`69/69` Jest pass, `29/29` Vitest pass, 0 lỗi kiến trúc/env/lint/build). | 🟢 Hoàn thiện 100% |
| 19 | [PROJECT-AUDIT-AND-MASTER-REPORT.md](file:///d:/Project/E-Community/docs/PROJECT-AUDIT-AND-MASTER-REPORT.md) | **Báo cáo Kiểm toán Toàn diện & Tổng quan Dự án (Master Report)** — Tổng hợp 15 giai đoạn, kiểm toán live Atlas, 10 lỗi/lỗ hổng đã sửa triệt để (`73/73` Jest, `30/30` Vitest, `0` lỗi/cảnh báo lint, `4/4` CI E2E). | 🟢 Hoàn thiện 100% |
| 20 | [UI-UX-AND-FULL-FLOW-QA-REPORT.md](file:///d:/Project/E-Community/docs/UI-UX-AND-FULL-FLOW-QA-REPORT.md) | **Báo cáo Kiểm định UI/UX, Responsive/Zoom & Full-Flow Chrome QA (Phase 14)** — Chuẩn hóa 100% bảng màu Warm Dark & Gold, fix toàn bộ lỗi tràn ngang Mobile/Zoom, nâng cấp Messenger Master-Detail, fix biểu đồ Admin UTC & WebSocket multiplexer (`14/14` Chrome E2E, `36/36` viewport checks `0px overflow`). | 🟢 Hoàn thiện 100% |
| 21 | [PHASE-15-GROUP1-2-HARDENING-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-15-GROUP1-2-HARDENING-REPORT.md) | **Báo cáo Kỹ thuật & Kiểm thử Giai đoạn 15 (Nhóm 1 & Nhóm 2)** — Tách DB `ecommunity_dev`, khóa tài khoản tức thì (HTTP + Socket.IO), dọn ảnh mồ côi Cloudinary, Sentry Vite Source Maps, xóa sạch 33/33 cảnh báo ESLint FE, job `e2e-smoke` trên GitHub Actions CI, Lazy Loading + Optimistic UI (`73/73` Jest, `30/30` Vitest, `4/4` CI E2E, `15/15` Chrome Full-Flow QA). | 🟢 Hoàn thiện 100% |
| 22 | [ROADMAP-PHASE-16-ONWARDS.md](file:///d:/Project/E-Community/docs/ROADMAP-PHASE-16-ONWARDS.md) | **Lộ trình Nâng cấp Tiếp theo — Giai đoạn 16+ (Nhóm A → Nhóm D)** — Nhóm A (`A1–A3`), Nhóm B (`B1–B3`), Nhóm C (`C1–C3`) & Nhóm D (`D1–D2`) đã hoàn thành **11/12**; riêng `D3` giữ backlog tùy chọn. | 🟢 11/12 (Phase 16–19 100%) |
| 23 | [PHASE-16-17-GROUP-A-B-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-16-17-GROUP-A-B-REPORT.md) | **Báo cáo Kỹ thuật & Kiểm định Toàn vẹn Giai đoạn 16 & 17 (Nhóm A & Nhóm B)** — Multi-Device Sessions (`sessions[]` + `jti` + thu hồi tức thì), Tìm kiếm Tiếng Việt không dấu + Highlight, Dọn Cloudinary Story TTL 24h (`purgeAt` + `CRON_SECRET`), Reply Story → DM, Tìm kiếm & Kho Media/File/Link trong Chat, Sửa & Ghim tin nhắn (`82/82` Jest, `35/35` Vitest, `5/5` Chrome E2E, `0` lint warnings). | 🟢 Hoàn thiện 100% |
| 24 | [PHASE-18-19-GROUP-C-D-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-18-19-GROUP-C-D-REPORT.md) | **Báo cáo Kỹ thuật & Kiểm định Toàn vẹn Giai đoạn 18 & 19 (Nhóm C & Nhóm D1–D2)** — Thông báo thông minh (gom nhóm 24h, bộ lọc, 6 tùy chọn, sự kiện nhóm), Link Preview OpenGraph chống SSRF, Private Account + 2FA TOTP RFC 6238 + Tự xóa tài khoản, Admin Audit Log & Duyệt bài trực tiếp, Bản nháp & Hẹn giờ đăng bài (`90/90` Jest, `37/37` Vitest, `6/6` Chrome E2E, `0` lint warnings). | 🟢 Hoàn thiện 100% |

---

## 3. BẢNG ĐÁNH GIÁ CHỨC NĂNG ĐÃ LÀM VÀ CÒN THIẾU (FEATURE CHECKLIST & AUDIT)

```mermaid
pie title Tỷ lệ hoàn thiện tổng thể hệ thống (Cập nhật 11/2026)
    "Đã hoàn thành & Hoạt động tốt" : 90
    "Cần nâng cấp / Thiếu sót UX" : 8
    "Chưa triển khai (Missing)" : 2
```

### 3.1 Các Chức Năng Đã Hoàn Thành (Implemented & Operational)
- [x] **Xác thực an toàn & Token Rotation (Task 1.1)**: Dual JWT Token, Refresh Token Rotation, Token Reuse Detection, lưu hoàn toàn trong `httpOnly, Secure, SameSite=None` Cookie chống XSS.
- [x] **Tối ưu Follow/Unfollow Atomic (Task 1.2)**: Toán tử nguyên tử MongoDB `$addToSet` và `$pull` chống Race Condition & Chặn tự follow.
- [x] **Đăng nhập Google OAuth 2.0 In Production (Task 1.3)**: Google Identity Services (GIS), xử lý TH1 đăng nhập nhanh và TH2 hoàn tất hồ sơ độc nhất.
- [x] **Xác thực Email OTP khi Đăng ký mới (Task 1.4)**: Băm bcrypt, TTL 10 phút, gửi qua Resend HTTPS API (Port 443), tự động kích hoạt và đăng nhập.
- [x] **Quên mật khẩu & Gửi OTP qua Email**: Luồng 4 bước UI/UX Pro Max, mã OTP 6 số hash bcrypt, MongoDB TTL 10 phút, cấp resetToken trung gian, gửi mail siêu tốc qua **Resend HTTPS API (Port 443)** không bị Render firewall chặn.
- [x] **Chống Brute-force & Spam (Rate Limiter)**: Áp dụng `authLimiter` (10 req/15m) cho login/register và `otpLimiter` (5 req/15m) cho forgot-password/verify-email, kết hợp `trust proxy`.
- [x] **Giao diện Auth UI/UX Pro Max**: Hero 2-column layout, hiển thị/ẩn mật khẩu, input icons, đếm ngược 60s, email masking.
- [x] **Quản lý Hồ sơ & Follow**: Cập nhật bio/avatar/cover, xem số lượng follower/following, follow/unfollow thời gian thực.
- [x] **Đăng bài viết & Thả tim**: Tạo bài viết đính kèm ảnh, thả tim/bỏ thả tim bài viết.
- [x] **Kiểm duyệt ảnh AI (Content Moderation)**: Tích hợp Sightengine API tự động chặn ảnh khiêu dâm/bạo lực.
- [x] **Bình luận bài viết**: Thêm, xem, xóa và thả tim bình luận.
- [x] **Trò chuyện trực tuyến (Messaging)**: Nhắn tin 1-1 thời gian thực, lưu trữ tin nhắn, danh sách hội thoại.
- [x] **Theo dõi trạng thái bạn bè (Presence Tracking)**: Hiển thị chấm xanh bạn bè Online/Offline thời gian thực.
- [x] **Gọi thoại & Video Call WebRTC**: Tích hợp PeerJS + Socket signaling + Twilio ICE Server cấp phát TURN/STUN.
- [x] **Thông báo thời gian thực (Notifications)**: Đẩy thông báo tức thì khi có người thả tim, bình luận, follow.
- [x] **Tìm kiếm toàn cục**: Tìm người dùng & bài viết có debounce.
- [x] **Kiểm toán mã nguồn tự động**: Tích hợp Graphify Knowledge Graph hỗ trợ phát hiện điểm nghẽn kiến trúc và AI context traversal.
- [x] **Album nhiều ảnh (Task 2.1)**: Upload nhiều ảnh cho bài viết (`Post.images: [String]`), hiển thị Grid 1/2/3+ ảnh kèm badge `+N`, xem ảnh phóng to dạng Lightbox Carousel có thumbnail & phím điều hướng.
- [x] **Nested Comments (Task 2.2)**: Hỗ trợ trả lời bình luận phân cấp đa cấp (max 3 cấp), cascading delete, notification cho người được reply.
- [x] **Emoji Picker (Task 2.3)**: Component `EmojiPickerButton` dùng chung 0-dependency (6 danh mục, tìm kiếm tiếng Việt/Anh, lưu gần đây `localStorage`, chèn đúng vị trí con trỏ) tích hợp cho Tạo bài viết, Bình luận và Trả lời bình luận.
- [x] **Following Feed & Composite Cursor Pagination (Task 2.4)**: 2 tab Khám phá / Đang theo dõi trên Home Feed, phân trang bằng Composite Cursor (`createdAt` + `_id`) + compound index MongoDB (`O(log N)`), loại bỏ `skip()` và `countDocuments()`.

### 3.2 Các Hạn Chế & Tính Năng Còn Thiếu Cần Cải Thiện (Gaps & Tech Debt Audit)

#### A. Trải Nghiệm Bài Viết & Bình Luận (Post & Comment UX - Nhóm 2)
1. ~~**Một ảnh duy nhất**: Bài viết mới chỉ hỗ trợ 1 ảnh, chưa hỗ trợ album ảnh (Carousel/Grid) hoặc video (Task 2.1).~~ ✅ **ĐÃ HOÀN THIỆN** (Upload nhiều ảnh, Grid `+N` & Lightbox Carousel; video/GIF để sau).
2. ~~**Bình luận phẳng (1-level)**: Chưa hỗ trợ bình luận phân cấp (Nested Replies / Trả lời bình luận con với `parentId`) (Task 2.2).~~ ✅ **ĐÃ HOÀN THIỆN 2026-11-16**
3. ~~**Emoji & Tương tác**: Chưa có Emoji Picker cho ô đăng bài và bình luận (Task 2.3).~~ ✅ **ĐÃ HOÀN THIỆN** (Component `EmojiPickerButton` 0-dependency, tìm kiếm song ngữ, lưu gần đây).
4. ~~**Thuật toán Feed đơn giản**: Chưa có trang New Feed lọc riêng bài viết của những người mình đang `following`, chưa hỗ trợ phân trang Cursor-based (Task 2.4).~~ ✅ **ĐÃ HOÀN THIỆN** (Tab Khám phá / Đang theo dõi + Composite Cursor `createdAt` + `_id`).

#### C. Trò Chuyện & WebRTC (Realtime & Call)
1. ~~**Đính kèm file trong Chat / Typing Indicator / Call Timeout 40s / Screen Sharing / Redis Adapter**~~ ✅ **ĐÃ HOÀN THIỆN** (Giai đoạn 3, 8 & 10).

#### D. Quản Lý File, Vận Hành & Agent Harness (Media, DevOps & Harness)
1. ~~**Nén ảnh `sharp` WebP, Automated Testing & CI/CD**~~ ✅ **ĐÃ HOÀN THIỆN** (Giai đoạn 4 & Agent Harness: `npm run verify`, ESLint, Jest + MongoDB Memory Server, Vitest, Playwright E2E, Docker Compose, Seed DB, Pino structured logging, `/health/ready`).
2. **Push Notification ngoài tab**: Chưa có Service Worker / Web Push Notification khi người dùng tắt trình duyệt.
3. ~~**Refactor God Files, TypeScript `any`, Message Index & Pino Logger (Nhóm 1)**~~ ✅ **ĐÃ HOÀN THIỆN** — Tách nhỏ toàn bộ 7 God files (100% file nguồn ≤ 600 dòng, 0 cảnh báo kiến trúc), xóa sạch 73 `any` (`no-explicit-any: error`), bổ sung 2 compound index cho `Message`, chuyển 100% runtime backend log sang `pino`, mở rộng bộ Jest Integration Tests (MongoDB Memory Server) + Vitest Store/Component Tests.

---

## 4. KẾ HOẠCH HÀNH ĐỘNG & ROADMAP NÂNG CẤP TIẾP THEO

### 🎯 Giai Đoạn 1: Hoàn Thiện An Ninh Nâng Cao & Đăng Nhập Nhanh (Ưu tiên Cao nhất)
- [x] Chuyển Refresh Token sang `httpOnly, Secure, SameSite` Cookie & Triển khai Refresh Token Rotation chống Replay Attack (Task 1.1).
- [x] Tối ưu câu lệnh Follow/Unfollow dùng `$addToSet` và `$pull` chống Race Condition & chặn tự follow (Task 1.2).
- [x] Tích hợp Google OAuth 2.0 (Google Login 1-click & Hoàn tất Profile Username) (Task 1.3).
- [x] Xác thực Email khi Đăng ký mới (Verify Email OTP) & Tự động kích hoạt đăng nhập (Task 1.4).

### 🎯 Giai Đoạn 2: Nâng Cấp Trải Nghiệm Bài Viết & Bình Luận (Tuần tiếp theo)
- [x] Nâng cấp Schema `Post` và UI hỗ trợ Album nhiều ảnh (Upload nhiều ảnh, Grid `+N` & Lightbox Carousel) (Task 2.1).
- [x] Triển khai Nested Comments (Bình luận phân cấp cha - con với `parentId`) - **HOÀN THIỆN 2026-11-16**.
- [x] Tích hợp Emoji Picker cho ô soạn thảo bài viết và bình luận (Task 2.3).
- [x] Xây dựng tab Feed "Đang theo dõi" (Following Feed) dùng Composite Cursor Pagination (Task 2.4).

### 🎯 Giai Đoạn 3: Nâng Cấp Chat Realtime & WebRTC Call
- [x] Cho phép gửi ảnh và file đính kèm trong khung Chat + Emoji Picker (Task 3.1).
- [x] Thêm Socket event `typing` / `stop_typing` hiển thị trạng thái đang soạn thảo (Task 3.2).
- [x] Bổ sung bộ đếm timeout 40s cho cuộc gọi và phát sinh thông báo "Cuộc gọi nhỡ" + tin nhắn hệ thống (Task 3.3).
- [x] Tính năng Chia sẻ màn hình (Screen Sharing) trong cuộc gọi WebRTC dùng `replaceTrack` (Task 3.4).

### 🎯 Giai Đoạn 4: Tối Ưu Hiệu Năng & DevOps
- [x] Tích hợp `sharp` nén ảnh tự động sang WebP (q=80, max 1920px) trước khi upload Cloudinary + Code Splitting (`React.lazy` + `Suspense`) trên Frontend (Task 4.1).
- [x] Đổi mật khẩu trong trang Cài đặt (`PATCH /api/users/change-password` + thu hồi phiên thiết bị khác) (Task 4.2).
- [x] Viết Unit Test / Integration Test với Jest & Supertest (12 test cases) + GitHub Actions CI/CD (`.github/workflows/ci.yml`) (Task 4.3).

### 🚀 Lộ Trình Nâng Cấp Tiếp Theo (Giai Đoạn 5–8 — Chuẩn Threads)
> Theo dõi chi tiết từng checkbox, API, UI và tiêu chí nghiệm thu tại: **[docs/ROADMAP-PHASE-5-TO-8.md](file:///d:/Project/E-Community/docs/ROADMAP-PHASE-5-TO-8.md)**
- **Giai đoạn 5 (P0):** ✅ **HOÀN THÀNH 100%** (Edit/Delete Post, Like Comment, Điều hướng & Share Link + Followers Modal, Xóa Mock Data trên Home — xem [PHASE5-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE5-QA-REPORT.md)).
- **Giai đoạn 6 (P1):** ✅ **HOÀN THÀNH 100%** — Repost & Quote Post, Bookmark + 4 Profile Tabs, `#Hashtag` + Chủ đề nổi bật + `@Mention` Notification, Hot/Trending Feed (Time-Decay `G=1.5`).
- **Giai đoạn 7 (P2):** ✅ **HOÀN THÀNH 100%** — Video ngắn trong bài viết (`25MB` Cloudinary), Polls bình chọn atomic (`2–4` lựa chọn), `ToastContainer` (xóa sạch `alert()`), `PostSkeleton` shimmer & `MobileBottomNav`.
- **Giai đoạn 8 (P3):** ✅ **HOÀN THÀNH 100%** — Block/Mute/Report + Quản lý an toàn trong Cài đặt, Reply Controls (`everyone | followers | nobody`), `@socket.io/redis-adapter` Pub/Sub (tự động kích hoạt qua `REDIS_URL`, fallback In-Memory + Graceful Shutdown).
- **Giai đoạn 9–11 (Mức 1 & Mức 2):** ✅ **HOÀN THÀNH 100%** — Hybrid Search + Hashtag tab + Recent Searches, Bảo mật `GET /api/users/` + dọn asset `4.78 MB` + ErrorBoundary + Sound Toggle, Chat Pro (Read Receipts realtime, Reaction, Reply, Thu hồi, Voice Message), Profile Pro (Pin Post, Social Links, Tích xanh, Gợi ý bạn chung), và Admin Moderation Dashboard RBAC (`/admin`) — xem [PHASE-9-TO-11-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-9-TO-11-REPORT.md).
- **Giai đoạn 12 (Nhóm 1 + Nhóm 2 A & B):** ✅ **HOÀN THÀNH 100%** — Tách sạch toàn bộ 7 God-files (≤ 600 dòng), 0 explicit `any`, Pino logger, Compound Index `Message`, **Messenger-Pro Unified Inbox + Group Chat RBAC**, và **Stories 24h (MongoDB TTL Index + Fullscreen Viewer + Viewers Drawer)** — xem [11-stories-24h-and-group-chat.md](file:///d:/Project/E-Community/docs/11-stories-24h-and-group-chat.md) và [PHASE-12-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-12-QA-REPORT.md).
- **Giai đoạn 13 (Nhóm 3 — Observability):** ✅ **HOÀN THÀNH 100%** — Gắn **Sentry Free Tier** toàn diện cho Backend (`@sentry/node`) + Frontend (`@sentry/react`), PII scrubbing, truy vết chéo `X-Request-Id`, hiển thị `Mã sự cố` trên `ErrorBoundary`, trạng thái `checks.sentry.enabled` trong `/health/ready`, kèm hướng dẫn tự cài Cron Ping trên web — xem [12-sentry-observability-and-uptime.md](file:///d:/Project/E-Community/docs/12-sentry-observability-and-uptime.md) và [PHASE-13-QA-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-13-QA-REPORT.md).
- **Giai đoạn 14 (UI/UX Pro Max & Full-Flow Responsive/Zoom QA):** ✅ **HOÀN THÀNH 100%** — Chuẩn hóa đồng bộ 100% Warm Dark & Gold, xử lý sạch tràn ngang Mobile/Zoom, nâng cấp Messenger Mobile Master-Detail, sửa biểu đồ Admin 7 ngày (UTC) và bộ điều phối WebSocket PeerJS/Socket.IO — xem [UI-UX-AND-FULL-FLOW-QA-REPORT.md](file:///d:/Project/E-Community/docs/UI-UX-AND-FULL-FLOW-QA-REPORT.md).
- **Giai đoạn 15 (Production Hardening, Zero Lint Warnings & CI E2E Automation):** ✅ **HOÀN THÀNH 100%** — Tách DB local `/ecommunity_dev` + bảo vệ `seed.js`, khóa tài khoản tức thì (HTTP + Socket.IO), tự dọn media mồ côi Cloudinary, Sentry Vite Source Maps opt-in, **0 lỗi / 0 cảnh báo ESLint** toàn dự án, job `e2e-smoke` tự động trên CI kèm cổng `0px overflow`, `loading="lazy" decoding="async"` & Optimistic UI rollback — xem [PHASE-15-GROUP1-2-HARDENING-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-15-GROUP1-2-HARDENING-REPORT.md).
- **Giai đoạn 16 & 17 (Nhóm A & Nhóm B — `A1–A3` + `B1–B3`):** ✅ **HOÀN THÀNH 100%** — Multi-Device Sessions & Quản lý thiết bị, Tìm kiếm Tiếng Việt không dấu + Highlight, Dọn Cloudinary cho Story hết hạn 24h (`purgeAt` + `CRON_SECRET`), Reply Story → DM, Tìm kiếm & Kho Ảnh/Tệp/Liên kết trong Chat, Sửa tin nhắn (15 phút) & Ghim tin nhắn (Direct & Group) — xem [PHASE-16-17-GROUP-A-B-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-16-17-GROUP-A-B-REPORT.md).
- **Giai đoạn 18 & 19 (Nhóm C `C1–C3` & Nhóm D `D1–D2`):** ✅ **HOÀN THÀNH 100%** — Thông báo thông minh (gom nhóm 24h, lọc *Tất cả/Chưa đọc/Nhắc đến*, 6 cài đặt thông báo, sự kiện nhóm), Link Preview OpenGraph chống SSRF, Tài khoản riêng tư & Duyệt Follow Requests, Xác thực 2 lớp 2FA TOTP (RFC 6238, AES-256-GCM, 0-dep) + Tự xóa tài khoản, Admin Audit Log & Duyệt bài trực tiếp, Bản nháp & Lên lịch đăng bài (`Zero-Leak` + Cron `CRON_SECRET`) — xem báo cáo chi tiết tại [PHASE-18-19-GROUP-C-D-REPORT.md](file:///d:/Project/E-Community/docs/PHASE-18-19-GROUP-C-D-REPORT.md).
