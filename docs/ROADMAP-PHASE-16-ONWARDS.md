# LỘ TRÌNH NÂNG CẤP TIẾP THEO — GIAI ĐOẠN 16+ (NHÓM A ĐẾN NHÓM D)

> **Dự án:** E-Community (BChat) — Mạng Xã Hội & Nền Tảng Trò Chuyện Thời Gian Thực  
> **Cơ sở lập kế hoạch:** Đánh giá trực tiếp từ schema, kiến trúc và mã nguồn sau khi hoàn thiện trọn vẹn **Giai đoạn 1–15** (xem [PROJECT-AUDIT-AND-MASTER-REPORT.md](PROJECT-AUDIT-AND-MASTER-REPORT.md) và [PHASE-15-GROUP1-2-HARDENING-REPORT.md](PHASE-15-GROUP1-2-HARDENING-REPORT.md))  
> **Ngày lập:** 2026-12-31  
> **Trạng thái:** 🟢 Nhóm A (`A1–A3`), Nhóm B (`B1–B3`), Nhóm C (`C1–C3`) & Nhóm D (`D1–D2`) đã hoàn thiện 100% (**11/12 hạng mục** — Phases 16–19); riêng `D3` giữ làm tùy chọn dài hạn theo quyết định của developer.  

---

## 1. Bảng Tổng Hợp Backlog (Nhóm A → Nhóm D)

| Nhóm | Chủ Đề Trọng Tâm | Mức Ưu Tiên | Số Hạng Mục | Tiến Độ | Trạng Thái |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **Nhóm A** | Nợ kiến trúc & vận hành thực tế (Multi-Device Sessions, Tìm kiếm Tiếng Việt không dấu, Dọn Cloudinary cho Story TTL 24h) | 🔴 P0 | 3 (`A1–A3`) | **`3 / 3` (100%)** | 🟢 Hoàn thành |
| **Nhóm B** | Nâng cấp Messenger & Stories Pro (Reply Story → DM, Tìm kiếm & Kho Media/File/Link trong Chat, Sửa & Ghim tin nhắn) | 🟠 P1 | 3 (`B1–B3`) | **`3 / 3` (100%)** | 🟢 Hoàn thành |
| **Nhóm C** | Mạng xã hội, Thông báo thông minh & Quyền riêng tư (Gom nhóm & Cài đặt Thông báo, Link Preview chống SSRF, Private Account, 2FA & Tự xóa TK) | 🟡 P2 | 3 (`C1–C3`) | **`3 / 3` (100%)** | 🟢 Hoàn thành |
| **Nhóm D** | Quản trị & Mở rộng dài hạn (Admin Audit Log & Duyệt bài trực tiếp `D1`, Lưu nháp/Lên lịch `D2`; riêng `D3` chủ động giữ backlog tùy chọn) | 🔵 P3 | 3 (`D1–D3`) | **`2 / 3` (`D1–D2` 100%)** | 🟢 Đạt phạm vi yêu cầu |
| **TỔNG** | **12 Hạng Mục Nâng Cấp Tiếp Theo** | — | **12** | **`11 / 12` (92%)** | 🟢 Hoàn tất Phase 16–19 |

---

## 2. Chi Tiết Từng Hạng Mục Theo Nhóm

---

### 🔴 NHÓM A (P0) — NỢ KIẾN TRÚC & VẬN HÀNH THỰC TẾ

> **Mục tiêu:** Xử lý triệt để 3 điểm yếu có thật đang tồn tại trong schema/hạ tầng hiện tại, tránh phát sinh trải nghiệm khó chịu hoặc tràn quota miễn phí khi có người dùng thật.

#### [x] Task A1 — Đăng nhập đa thiết bị & Quản lý phiên (`Multi-Device Sessions`) ✅
- **Ưu tiên:** P0 | **Effort:** Trung bình | **Impact:** Rất cao
- **Hiện trạng trong code:** `backend/models/User.js` hiện lưu duy nhất 1 trường `refreshToken: String`. Khi cùng một tài khoản đăng nhập thêm trên thiết bị thứ hai (ví dụ PC + Điện thoại), `refreshToken` cũ bị ghi đè → thiết bị kia bị tự động đăng xuất khi token hết hạn.
- **Phạm vi dự kiến:**
  - **Backend:**
    - [x] Chuyển từ `refreshToken: String` sang mảng `sessions: [{ sessionId, tokenHash, deviceName, userAgent, ip, createdAt, lastActiveAt }]` (giới hạn tối đa ví dụ `5–10` phiên/tài khoản, vẫn giữ Refresh Token Rotation + Reuse Detection theo từng `sessionId`).
    - [x] Bổ sung API `GET /api/users/sessions` (liệt kê phiên đang hoạt động, đánh dấu phiên hiện tại), `DELETE /api/users/sessions/:sessionId` (đăng xuất 1 thiết bị từ xa), `DELETE /api/users/sessions` (đăng xuất tất cả thiết bị khác).
    - [x] Đảm bảo đổi mật khẩu hoặc bị khóa tài khoản (`isSuspended`) thu hồi sạch toàn bộ `sessions[]`.
  - **Frontend:**
    - [x] Thêm mục **"Thiết bị đang đăng nhập"** trong `frontend/src/pages/SettingPage/Setting.tsx` hiển thị tên thiết bị/trình duyệt, thời gian hoạt động gần nhất và nút **Đăng xuất** / **Đăng xuất tất cả thiết bị khác**.
- **Ràng buộc Cloud:** Không tốn thêm dịch vụ ngoài; giữ nguyên cookie `httpOnly, Secure, SameSite=None` trên Render/Vercel.
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh bằng 4 Jest integration tests (`phase16-group-a.integration.test.js`) + Playwright E2E.

#### [x] Task A2 — Tìm kiếm Tiếng Việt không dấu & xếp hạng thông minh hơn ✅
- **Ưu tiên:** P0 | **Effort:** Thấp–Trung bình | **Impact:** Cao
- **Hiện trạng trong code:** `backend/services/searchService.js` hiện dùng `$regex` trực tiếp trên `fullname`, `username`, `content`. Khi người dùng gõ không dấu (`"le bao"`) sẽ không khớp chuỗi có dấu (`"Lê Bảo"`), đồng thời kết quả chưa sắp theo mức độ khớp (exact match > prefix > chứa từ khóa).
- **Phạm vi dự kiến:**
  - **Phương án 1 (Nhẹ, chạy tốt cả in-memory test & Atlas M0):** Lưu thêm trường chuẩn hóa bỏ dấu viết thường (`fullnameNormalized`, `contentNormalized` bằng hàm `removeVietnameseTones`) + index hỗ trợ tìm kiếm song song có dấu & không dấu, kèm chấm điểm ưu tiên khớp chính xác/bắt đầu bằng từ khóa.
  - **Phương án 2 (Nâng cao cho quy mô lớn):** Cấu hình **MongoDB Atlas Search** (`$search`) trên cluster Atlas M0, fallback về Phương án 1 khi chạy `mongodb-memory-server` trong Jest/CI.
  - **Backend & Frontend:**
    - [x] Chuẩn hóa query đầu vào ở `searchService.js` và backfill dữ liệu cũ qua script an toàn (hỗ trợ khớp tức thì cả dữ liệu cũ chưa backfill bằng `buildAccentInsensitiveRegex`).
    - [x] Highlight từ khóa khớp trong kết quả `frontend/src/pages/SearchPage/`.
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh bằng Jest integration tests + Vitest `highlightSearchText.test.ts` + Playwright E2E.

#### [x] Task A3 — Tự động dọn ảnh/video Cloudinary cho Story hết hạn 24h ✅
- **Ưu tiên:** P0 | **Effort:** Thấp | **Impact:** Cao (bảo vệ quota Cloudinary Free)
- **Hiện trạng trong code:** `backend/models/Story.js` dùng MongoDB TTL Index `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) để tự xóa bản ghi sau 24 giờ. Tuy nhiên TTL Index chạy ngầm dưới tầng MongoDB, **không gọi middleware Node.js**, nên ảnh/video của các Story hết hạn tự nhiên sẽ nằm mồ côi vĩnh viễn trên Cloudinary.
- **Phạm vi dự kiến:**
  - **Backend:**
    - [x] Tách thời điểm ẩn trên UI (`expiresAt`, 24h) và thời điểm TTL xóa cứng khỏi DB (`purgeAt = expiresAt + 24h`) để job dọn dẹp kịp đọc `mediaUrl` trước khi MongoDB xóa mất bản ghi.
    - [x] Bổ sung `cleanupExpiredStoriesMedia()` trong `backend/services/storyService.js` gọi lại `cloudinaryCleanupService.destroyCloudinaryUrls(...)` và đánh dấu `mediaCleanedAt` / xóa bản ghi ngay sau khi hủy Cloudinary thành công.
    - [x] Mở endpoint nội bộ bảo vệ bằng `CRON_SECRET` (`POST /api/stories/internal/cleanup-expired` qua `cronAuth.js` + quét cơ hội 30 phút/lần) để gọi định kỳ từ `cron-job.org` (miễn phí).
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh `503`/`401`/`200`, idempotent 100%, không chạm Story đang còn hạn (`phase16-group-a.integration.test.js`).

---

### 🟠 NHÓM B (P1) — NÂNG CẤP MESSENGER & STORIES PRO

> **Mục tiêu:** Lấp đầy các tương tác hàng ngày mà người dùng quen thuộc trên Messenger/Instagram/Zalo, giúp 2 trụ cột Chat và Stories gắn kết chặt với nhau.

#### [x] Task B1 — Trả lời Story gửi thẳng vào khung Chat 1-1 (`Story Reply → DM`) ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Rất cao
- **Hiện trạng trong code:** `StoryViewerModal` hiện cho xem Story, thả reaction emoji (bắn thông báo `story_react`), nhưng chưa có ô nhập phản hồi gửi vào tin nhắn riêng.
- **Phạm vi dự kiến:**
  - **Backend:**
    - [x] Mở rộng `backend/models/Message.js` thêm trường tùy chọn `storyReply: { storyId, mediaUrl, mediaType, caption, backgroundColor, ownerId, expiresAt }` (lưu snapshot nhẹ để kể cả sau 24h Story hết hạn, đoạn chat vẫn hiển thị ngữ cảnh *"Đã trả lời tin"* hợp lý).
    - [x] Bổ sung API `POST /api/stories/:id/reply` (kiểm tra block/privacy, tạo tin nhắn 1-1, cập nhật `lastMessage` và phát Socket.IO realtime tới người nhận).
  - **Frontend:**
    - [x] Thêm thanh nhập **"Trả lời tin..."** ngay phía dưới `StoryViewerModal` (ẩn khi xem tin của chính mình; tự pause timer Story khi đang gõ).
    - [x] Render thẻ trích dẫn Story nhỏ gọn phía trên bong bóng tin nhắn trong `MessagePage` (bấm vào mở Story nếu còn hạn, hiện nhãn *"Tin đã hết hạn"* nếu quá 24h).
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh bằng Jest integration tests (`phase17-group-b.integration.test.js`) cho privacy, block, tự trả lời & tin hết hạn.

#### [x] Task B2 — Tìm kiếm tin nhắn trong hội thoại & Kho Ảnh / File / Link đã chia sẻ ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Hiện trạng trong code:** Trong `MessagePage`, khung chat đã hỗ trợ gửi ảnh, video, file, voice, nhưng muốn tìm lại một tin nhắn cũ hoặc một tệp PDF/ảnh đã gửi từ tuần trước phải cuộn tay vô tận.
- **Phạm vi dự kiến:**
  - **Backend:**
    - [x] Bổ sung endpoint tìm kiếm tin nhắn trong 1 đoạn chat 1-1 hoặc 1 nhóm: `GET /api/messages/search?friendId=...&q=...` và `GET /api/conversations/:id/messages/search?q=...` (chỉ trả tin chưa bị thu hồi, có kiểm tra quyền thành viên).
    - [x] Bổ sung endpoint lấy kho đa phương tiện phân trang: `GET /api/messages/shared-media` / `GET /api/conversations/:id/shared-media` lọc theo 3 tab `media` (ảnh/video), `files` (tài liệu/audio), `links` (URL trong nội dung).
  - **Frontend:**
    - [x] Thêm nút kính lúp trên header khung chat để mở thanh tìm kiếm nội bộ + bấm kết quả nhảy/cuộn tới đúng tin nhắn (highlight tạm 2 giây).
    - [x] Thêm Drawer/Panel **"Kho lưu trữ cuộc trò chuyện"** (3 tab **Ảnh/Video · Tệp · Liên kết**), click ảnh mở Lightbox, click file tải xuống (giữ `decodeDisplayFilename`).
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh bằng Jest integration tests (1-1 + Group RBAC `403` cho người ngoài) + Playwright E2E.

#### [x] Task B3 — Sửa tin nhắn đã gửi (`Edit Message`) & Ghim tin nhắn (`Pin Message`) ✅
- **Ưu tiên:** P1 | **Effort:** Thấp–Trung bình | **Impact:** Trung bình–Cao
- **Hiện trạng trong code:** `Message.js` chỉ hỗ trợ thu hồi (`isDeleted`), chưa có chỉnh sửa lỗi chính tả (`editedAt`); `Conversation.js` chưa hỗ trợ ghim tin nhắn thông báo quan trọng lên đầu cuộc trò chuyện.
- **Phạm vi dự kiến:**
  - **Backend:**
    - [x] Thêm `editedAt: Date`, `pinnedAt`, `pinnedBy` vào `Message.js` và `pinnedMessages: [{ type: ObjectId, ref: 'Message' }]` (tối đa 5 tin) vào `Conversation.js`.
    - [x] API `PATCH /api/messages/:id` (chỉ người gửi, trong cửa sổ 15 phút, chỉ tin `text`, không cho sửa tin đã xóa) + sự kiện socket `message_edited`.
    - [x] API `POST/DELETE /api/conversations/:id/pin/:messageId` & `POST/DELETE /api/messages/:id/pin` + tin nhắn hệ thống & sự kiện socket `conversation_pinned_updated` / `direct_pinned_updated`.
  - **Frontend:**
    - [x] Thêm nút **Sửa** trong menu tin nhắn của chính mình → sửa ngay trên `ChatComposer`, hiển thị nhãn nhỏ `Đã chỉnh sửa`.
    - [x] Thanh banner **Tin nhắn đã ghim** gọn phía dưới header chat (bấm để nhảy tới tin nhắn hoặc mở danh sách tin ghim).
- **Tiêu chí nghiệm thu (AC):** Pass — đã xác minh bằng Jest integration tests (`phase17-group-b.integration.test.js`), Vitest (`messageStore.phase17.test.ts`) và Playwright E2E.

---

### 🟡 NHÓM C (P2) — MẠNG XÃ HỘI, THÔNG BÁO THÔNG MINH & QUYỀN RIÊNG TƯ

> **Mục tiêu:** Giảm nhiễu thông báo, làm nội dung chia sẻ sinh động hơn và nâng chuẩn bảo vệ tài khoản cho người dùng cuối.

#### [x] Task C1 — Thông báo thông minh (Gom nhóm, Bộ lọc, Cài đặt theo loại & Thông báo Nhóm) ✅
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Cao
- **Hiện trạng trong code:** Đã hoàn thiện trong Phase 18 (`Notification.js`, `User.notificationPreferences`, `notificationService.js`, `NotificationBell.tsx`, `NotificationPrefsPanel.tsx`).
- **Phạm vi đã hoàn thành:**
  - **Backend:**
    - [x] Thêm enum `group_added`, `group_mention`, `follow_request`, `follow_accepted` vào `Notification.js` và phát thông báo từ `conversationService.js`.
    - [x] Hỗ trợ gom nhóm (aggregation/grouping ở tầng service theo `type + post/story` trong cửa sổ 24h) để trả về dạng *"A, B và N người khác đã thích bài viết của bạn"*.
    - [x] Thêm `notificationPreferences` vào `User.js` (bật/tắt từng nhóm: `likes`, `comments`, `follows`, `mentions`, `stories`, `groups`) + API `GET/PATCH /api/users/notification-preferences`.
  - **Frontend:**
    - [x] Thêm tab lọc trong popover Thông báo (**Tất cả / Chưa đọc / Nhắc đến**).
    - [x] Thêm công tắc bật/tắt từng loại thông báo trong `SettingPage`.
- **Tiêu chí nghiệm thu (AC):** Pass — xác minh qua `phase18-group-c.integration.test.js`, `notificationStore.phase18.test.ts` & Playwright E2E #6.

#### [x] Task C2 — Link Preview (OpenGraph Card) cho Bài viết & Tin nhắn ✅
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Trung bình–Cao
- **Hiện trạng trong code:** Đã hoàn thiện trong Phase 18 (`linkPreviewService.js`, `GET /api/utils/link-preview`, `LinkPreviewCard.tsx`, `useLinkPreview.ts`).
- **Phạm vi đã hoàn thành:**
  - **Backend:**
    - [x] Tạo `backend/services/linkPreviewService.js` + endpoint `GET /api/utils/link-preview?url=...` (cache TTL 15 phút).
    - [x] **Bảo mật SSRF:** chỉ cho phép `http:`/`https:`, phân giải DNS chặn tuyệt đối dải IP nội bộ/private/loopback/link-local/metadata `169.254.169.254`/IPv4-mapped IPv6, kiểm tra lại qua redirect, timeout `3s`, đọc tối đa `512 KB` HTML.
    - [x] Lưu optional `linkPreview` trên `Post` & `Message`.
  - **Frontend:**
    - [x] Hiển thị thẻ preview chuẩn Warm Dark & Gold kèm nút `×` ẩn trước khi đăng bài hoặc gửi tin.
- **Tiêu chí nghiệm thu (AC):** Pass — xác minh chặn toàn bộ vector SSRF & lưu OpenGraph metadata trên Post/Message (`phase18-group-c.integration.test.js`).

#### [x] Task C3 — Quyền riêng tư & Bảo mật nâng cao (Private Account, 2FA TOTP & Tự xóa tài khoản) ✅
- **Ưu tiên:** P2 | **Effort:** Cao | **Impact:** Cao
- **Hiện trạng trong code:** Đã hoàn thiện trọn vẹn 3 sub-task trong Phase 18 (`accountSecurityService.js`, `totpUtils.js`, `PrivacySecurityPanels.tsx`, `Login.tsx`).
- **Phạm vi đã hoàn thành:**
  - **Sub-task C3.1 — Tài khoản riêng tư (`isPrivateAccount`) & Duyệt Follow Requests:**
    - [x] Thêm `isPrivateAccount` và `followRequests[]` vào `User.js`, API chấp nhận/từ chối yêu cầu theo dõi, ẩn bài viết/stories của tài khoản riêng tư với người chưa được duyệt, kèm thông báo `follow_request` / `follow_accepted`.
  - **Sub-task C3.2 — Xác thực 2 lớp (2FA — TOTP Authenticator):**
    - [x] Tích hợp chuẩn RFC 6238 (0 npm dependency), lưu secret mã hóa AES-256-GCM + 8 mã khôi phục (`backupCodes` băm bcrypt), bổ sung bước nhập mã 6 số / Backup Code sau đăng nhập khi user bật 2FA.
  - **Sub-task C3.3 — Tự xóa tài khoản:**
    - [x] Xác nhận `XOA TAI KHOAN` + mật khẩu → thu hồi toàn bộ phiên, ngắt Socket.IO, dọn dữ liệu DB và Cloudinary sạch sẽ.
- **Tiêu chí nghiệm thu (AC):** Pass — 3 suite integration tests riêng trong `phase18-group-c.integration.test.js` + Playwright E2E #6.

---

### 🔵 NHÓM D (P3) — QUẢN TRỊ & MỞ RỘNG DÀI HẠN

> **Mục tiêu:** Chuẩn bị công cụ vận hành khi cộng đồng đông lên và các mở rộng trải nghiệm tùy chọn theo nhu cầu sản phẩm.

#### [x] Task D1 — Admin Audit Log & Quản lý Bài viết trực tiếp ✅
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Trung bình (cao khi có nhiều Admin/Moderator)
- **Hiện trạng trong code:** Đã hoàn thiện trong Phase 19 (`AuditLog.js`, `auditLogService.js`, `AdminPostsTab.tsx`, `AdminAuditLogTab.tsx`).
- **Phạm vi đã hoàn thành:**
  - **Backend:**
    - [x] Tạo model `backend/models/AuditLog.js` (`actor`, `action`, `targetType`, `targetId`, `reason`, `metadata`, `createdAt`, index `{ createdAt: -1 }`).
    - [x] Tự ghi log trong mọi thao tác ghi của `adminService.js` (xóa bài, khóa/mở khóa user, cấp/gỡ tích xanh, xử lý report).
    - [x] Bổ sung API `GET /api/admin/audit-logs`, `GET /api/admin/posts` và `DELETE /api/admin/posts/:id`.
  - **Frontend:**
    - [x] Thêm tab **Nhật ký kiểm duyệt** và tab **Bài viết** trên `AdminPage`.
- **Tiêu chí nghiệm thu (AC):** Pass — xác minh qua `phase19-group-d.integration.test.js`, `admin-rbac.test.js` & Playwright E2E #6.

#### [x] Task D2 — Lưu nháp (`Drafts`) & Lên lịch đăng bài (`Scheduled Posts`) ✅
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Trung bình
- **Hiện trạng trong code:** Đã hoàn thiện trong Phase 19 (`Post.status`/`scheduledAt`, `postSchedulerService.js`, `PostScheduleBar.tsx`, `ProfileDraftsPanel.tsx`).
- **Phạm vi đã hoàn thành:**
  - [x] **Frontend:** Tự lưu/khôi phục nháp cục bộ theo `userId` (`localStorage`), nút **Lưu nháp** & chọn **Hẹn giờ đăng** trong `CreatePostModal`, kèm tab **Nháp** trên trang cá nhân để **Đăng ngay** / **Xóa**.
  - [x] **Backend:** `status: 'published' | 'draft' | 'scheduled'` + `scheduledAt` trên `Post.js`, chống rò rỉ 100% trên mọi truy vấn công khai, `POST /api/posts/:id/publish-now`, và endpoint cron `POST /api/posts/internal/publish-scheduled` bảo vệ bằng `CRON_SECRET` + quét cơ hội 60s.
- **Tiêu chí nghiệm thu (AC):** Pass — xác minh Zero-Leak & Cron Idempotency qua `phase19-group-d.integration.test.js` & Playwright E2E #6.

#### [ ] Task D3 — Mở rộng dài hạn tùy chọn (Group Call / Light Theme / PWA)
- **Ưu tiên:** P3 | **Effort:** Cao | **Impact:** Tùy định hướng sản phẩm
- **Các nhánh có thể cân nhắc khi thực sự cần:**
  - **D3.1 — Gọi nhóm Audio/Video (Group Call):** Mở rộng WebRTC cho phòng nhóm nhỏ (`3–4` người theo mô hình Mesh qua PeerJS sẵn có, hoặc chuyển sang SFU như LiveKit nếu cần phòng đông người).
  - **D3.2 — Chuyển đổi giao diện Sáng / Tối (Light / Dark Theme Switcher):** Chuyển màu trong `frontend/src/styles/_variables.scss` sang CSS Custom Properties (`--bg-main`, `--bg-card`, `--text-primary`...) vẫn giữ **Warm Dark & Gold** làm mặc định.
  - **D3.3 — PWA & Web Push Notification / Mobile Wrapper:** Chỉ triển khai khi muốn đưa BChat lên màn hình chính điện thoại và cần nhận thông báo ngay cả khi đóng trình duyệt.

---

## 3. Khuyến Nghị Thứ Tự Thực Hiện

1. **Bước đệm (Trước khi mở Phase 16):** Chạy chốt `npm run verify` + `npm run format:check` và commit/push toàn bộ công việc Phase 15 + migration script + loạt sửa UI/UX hiện có để tạo mốc ổn định.
2. **Phase 16 (Khuyên làm đầu tiên — Nhóm A):** `A1` (Multi-Device Sessions) + `A2` (Tìm kiếm Tiếng Việt không dấu) + `A3` (Dọn Cloudinary Story TTL 24h).
3. **Phase 17 (Đẩy mạnh trải nghiệm tương tác — Nhóm B):** `B1` (Reply Story → DM) + `B2` (Tìm kiếm & Kho Media trong Chat) + `B3` (Sửa & Ghim tin nhắn).
4. **Phase 18+ (Chọn lọc theo nhu cầu thực tế — Nhóm C & D):** Chỉ chọn những mục phục vụ đúng người dùng mục tiêu của dự án (tránh làm dư tính năng không ai dùng).
