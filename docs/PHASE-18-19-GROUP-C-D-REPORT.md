# BÁO CÁO KỸ THUẬT & KIỂM ĐỊNH TOÀN VẸN — GIAI ĐOẠN 18 & 19 (NHÓM C & NHÓM D1–D2)

> **Dự án:** E-Community (BChat) — Mạng Xã Hội & Nền Tảng Trò Chuyện Thời Gian Thực  
> **Ngày hoàn thành:** 2026-12-31  
> **Phạm vi thực hiện:** Hoàn thiện 100% **Nhóm C (`C1`, `C2`, `C3.1`, `C3.2`, `C3.3`)** và **Nhóm D (`D1`, `D2` — bỏ qua `D3` theo chỉ đạo developer)** từ [ROADMAP-PHASE-16-ONWARDS.md](ROADMAP-PHASE-16-ONWARDS.md)  
> **Trạng thái kiểm định:** 🟢 **100% PASS — ZERO REGRESSION** (`14/14` Jest `90/90`, `14/14` Vitest `37/37`, `6/6` Playwright Chrome E2E, `0` lỗi/cảnh báo ESLint & Kiến trúc, `0` gói npm cài thêm)

---

## 1. Tóm Tắt Điều Hành (Executive Summary)

Toàn bộ 5 hạng mục lớn thuộc **Phase 18 (Nhóm C)** và **Phase 19 (Nhóm D1–D2)** đã được triển khai theo đúng kỷ luật kiến trúc phân tầng (`routes → middleware → controllers → services → models`), **0 phụ thuộc npm mới** (TOTP RFC 6238, AES-256-GCM và trình phân tích OpenGraph chống SSRF đều viết thuần trên Node.js built-ins), và kiểm định tính toàn vẹn hồi quy sau **từng task** để đảm bảo không ảnh hưởng bất kỳ tính năng cũ nào từ Phase 1–17:

| Mã Task | Hạng Mục Triển Khai | Kết Quả Kiểm Định Toàn Vẹn | Trạng Thái |
| :---: | :--- | :--- | :---: |
| **C1** | **Thông báo thông minh** (Gom nhóm 24h, Bộ lọc *Tất cả / Chưa đọc / Nhắc đến*, Cài đặt 6 loại thông báo, `group_added` & `group_mention`) | `phase18-group-c.integration.test.js` + `notificationStore.phase18.test.ts` + E2E #6 | 🟢 Hoàn thành |
| **C2** | **Link Preview (OpenGraph Card) chống SSRF** cho Bài viết & Tin nhắn | Chặn 100% private IPv4/IPv6, localhost, metadata `169.254.169.254`, IPv4-mapped IPv6, DNS rebind & redirect độc hại | 🟢 Hoàn thành |
| **C3.1** | **Tài khoản riêng tư (`Private Account`)** & Duyệt yêu cầu theo dõi (`Follow Requests`) | Ẩn bài viết/Stories khỏi người chưa theo dõi; tự động duyệt khi tắt Private | 🟢 Hoàn thành |
| **C3.2** | **Xác thực 2 lớp (2FA TOTP RFC 6238)** + Mã khôi phục bcrypt + Đăng nhập 2 bước | Secret mã hóa AES-256-GCM; login hỗ trợ cả mã 6 số TOTP & Backup Code dùng 1 lần | 🟢 Hoàn thành |
| **C3.3** | **Tự xóa tài khoản (`Self Account Deletion`)** | Yêu cầu xác nhận `XOA TAI KHOAN` + mật khẩu; thu hồi phiên, ngắt Socket.IO, dọn DB & Cloudinary | 🟢 Hoàn thành |
| **D1** | **Admin Audit Log** & **Kiểm duyệt Bài viết trực tiếp** trên `/admin` | Mọi thao tác Admin ghi nhật ký truy vết; non-admin bị chặn `403`; 0 hồi quy `admin-rbac.test.js` | 🟢 Hoàn thành |
| **D2** | **Bản nháp (`Drafts`) & Lên lịch đăng bài (`Scheduled Posts`)** | Chống rò rỉ 100% ra Feed, Search, Hashtag, Profile, Post Detail (`404`); Cron `CRON_SECRET` idempotent | 🟢 Hoàn thành |
| **D3** | *Group Call / Light Mode / PWA* | *Chủ động bỏ qua theo phạm vi developer đã duyệt* | ⏭️ Bỏ qua |

---

## 2. Kiến Trúc & Chi Tiết Kỹ Thuật Từng Hạng Mục

```mermaid
flowchart LR
    subgraph Phase18["Phase 18 — Nhóm C (Mạng Xã Hội & Bảo Mật)"]
        C1["C1: Smart Notifications\n(Grouping 24h + Filters + 6 Prefs + Group Events)"]
        C2["C2: SSRF-Safe Link Preview\n(DNS/CIDR Guard + 15m Cache + OG Card)"]
        C3["C3: Account Security\n(Private + 2FA TOTP AES-GCM + Self Delete)"]
    end

    subgraph Phase19["Phase 19 — Nhóm D (Quản Trị & Sáng Tạo Nội Dung)"]
        D1["D1: Admin AuditLog\n(AuditLog Model + Direct Post Moderation)"]
        D2["D2: Drafts & Scheduled Posts\n(Zero-Leak Filters + Publish-Now + Cron Auth)"]
    end

    C1 --> UserModel[("User & Notification")]
    C2 --> PostMsg[("Post & Message")]
    C3 --> AuthFlow["Auth Session & OptionalAuth"]
    D1 --> AdminDB[("AuditLog Collection")]
    D2 --> PostScheduler["postSchedulerService + cronAuth"]
```

### 2.1 Task C1 — Thông Báo Thông Minh (Grouping, Filters, Preferences & Group Events)
- **Backend:**
  - `backend/models/Notification.js`: Mở rộng enum `type` thêm `group_added`, `group_mention`, `follow_request`, `follow_accepted` và tham chiếu `conversation: ObjectId`.
  - `backend/models/User.js`: Bổ sung `notificationPreferences` (`likes`, `comments`, `follows`, `mentions`, `stories`, `groups` — mặc định `true`).
  - `backend/services/notificationService.js`:
    - Kiểm tra `notificationPreferences` trước khi lưu/bắn Socket.IO (tắt loại nào sẽ không tạo và không làm phiền).
    - `groupNotificationItems()` gom thông báo trùng loại trên cùng đối tượng (`post`/`story`) trong cửa sổ 24 giờ khi gọi `?grouped=true`, trả về `groupCount`, `groupSenders[]`, `groupedIds[]`.
    - Hỗ trợ bộ lọc `filter=all|unread|mentions` và đánh dấu đã đọc hàng loạt qua `PATCH /api/notifications/:id/read` (`body.ids`).
    - Bổ sung `notifyGroupAdded` (gọi khi tạo nhóm / thêm thành viên) và `notifyGroupMentions` (khi `@username` trong tin nhắn nhóm tại `conversationService.js`).
  - API mới: `GET /api/users/notification-preferences`, `PATCH /api/users/notification-preferences`.
- **Frontend:**
  - Tách `frontend/src/components/Header/NotificationBell.tsx` từ `Header.tsx` (giữ file gọn ≤ 600 dòng) với 3 tab lọc **Tất cả / Chưa đọc / Nhắc đến**, hiển thị gộp người gửi (*"A, B và N người khác..."*) và điều hướng đúng nhóm/cài đặt/story.
  - Tạo `frontend/src/pages/SettingPage/NotificationPrefsPanel.tsx` gắn trong `/setting`.
  - Cập nhật `frontend/src/stores/notificationStore.ts` hỗ trợ `activeFilter`, `grouped=true` và batch `markAsRead(id, groupedIds)`.

### 2.2 Task C2 — Link Preview (OpenGraph Card) Chống SSRF
- **Backend (`backend/services/linkPreviewService.js`, `utilsController.js`, `utilsRoutes.js`):**
  - Endpoint `GET /api/utils/link-preview?url=...` (yêu cầu đăng nhập `authMiddleware`, cache bộ nhớ TTL 15 phút).
  - **Phòng thủ SSRF nhiều lớp:**
    1. Chỉ chấp nhận giao thức `http:` / `https:`.
    2. Chặn hostname nội bộ (`localhost`, `*.local`, `*.internal`, `*.localhost`, IP literal nội bộ).
    3. Phân giải DNS toàn bộ địa chỉ IPv4/IPv6 trước khi kết nối và từ chối mọi dải IP riêng/đặc biệt (`0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16` metadata cloud, `172.16.0.0/12`, `192.168.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`, và IPv4-mapped IPv6 `::ffff:127.0.0.1`).
    4. Xử lý redirect thủ công (tối đa 2 bước), kiểm tra lại SSRF trên mỗi đích chuyển hướng.
    5. Giới hạn timeout `3s` và cắt luồng đọc tối đa `512 KB` HTML để tránh cạn kiệt bộ nhớ.
  - Lưu optional `linkPreview` đã được làm sạch qua `sanitizeLinkPreviewInput()` trên `Post.js` & `Message.js`.
- **Frontend (`frontend/src/components/LinkPreview/`):**
  - `useLinkPreview.ts` tự nhận diện URL đầu tiên (debounce), cho phép bấm `×` ẩn preview trước khi gửi; `LinkPreviewCard.tsx` hiển thị thẻ chuẩn Warm Dark & Gold trong `CreatePostModal.tsx`, `Post.tsx`, `ChatComposer.tsx`, `MessageBubble.tsx`.

### 2.3 Task C3 — Tài Khoản Riêng Tư, 2FA TOTP & Tự Xóa Tài Khoản
- **C3.1 — Private Account & Follow Requests:**
  - `User.js`: `isPrivateAccount: Boolean` và `followRequests: [ObjectId]`.
  - `userService.js`: Follow tài khoản riêng tư tạo yêu cầu `follow_request` thay vì follow ngay; Unfollow đồng thời hủy yêu cầu đang chờ.
  - Chuyển từ Private → Public tự động duyệt toàn bộ yêu cầu đang chờ (`accountSecurityService.updateAccountPrivacy`).
  - Bảo vệ nội dung bằng `optionalAuth`: `postCrudService.getPostsByUserId` trả `{ data: [], isPrivateRestricted: true }`, `postFeedService.js` và `storyService.js` ẩn bài/story của tài khoản riêng tư chưa được theo dõi.
- **C3.2 — Xác thực 2 lớp (2FA TOTP RFC 6238 — 0 npm dependency):**
  - `backend/utils/totpUtils.js`: Tự cài đặt chuẩn Base32, HMAC-SHA1 TOTP (`±1` step 30s tolerance), mã hóa secret bằng **AES-256-GCM** (hỗ trợ biến môi trường tùy chọn `TWO_FACTOR_ENCRYPTION_KEY`, fallback dẫn xuất SHA-256 an toàn từ `ACCESS_TOKEN_SECRET`), sinh 8 mã khôi phục (`backupCodes`) lưu dưới dạng bcrypt hash.
  - `authSessionService.js`: Nếu tài khoản bật 2FA, `POST /api/users/login` trả `{ requireTwoFactor: true, twoFactorToken }` (JWT ngắn hạn 5 phút) thay vì cấp phiên ngay; bước 2 gọi `POST /api/users/login/2fa` chấp nhận mã 6 số TOTP hoặc Backup Code dùng 1 lần.
  - Đã thêm `/api/users/login/2fa` vào danh sách loại trừ retry 401 trong `frontend/src/api/axios.ts` (đảm bảo bất biến Harness #5).
- **C3.3 — Tự xóa tài khoản (`DELETE /api/users/me`):**
  - Yêu cầu chuỗi xác nhận chính xác `XOA TAI KHOAN` + xác minh mật khẩu (tài khoản local).
  - Thu hồi toàn bộ `sessions[]`, ngắt Socket.IO tức thì (`forceDisconnectUser`), dọn toàn bộ bài viết, bình luận, tin nhắn, thông báo, story, report, tham chiếu follow/block/mute và hủy ảnh/video mồ côi trên Cloudinary.
- **Frontend:**
  - `frontend/src/pages/SettingPage/PrivacySecurityPanels.tsx` tích hợp đầy đủ 3 mục (Tài khoản riêng tư + duyệt yêu cầu, Thiết lập/Tắt 2FA + hiện mã khôi phục 1 lần, Vùng nguy hiểm Xóa tài khoản).
  - `frontend/src/pages/LoginPage/Login.tsx`: Màn hình nhập mã xác thực 2 bước (hỗ trợ chuyển nhanh sang nhập Backup Code).

### 2.4 Task D1 — Admin Audit Log & Kiểm Duyệt Bài Viết Trực Tiếp
- **Backend:**
  - Tạo model `backend/models/AuditLog.js` (`actor`, `action`, `targetType`, `targetId`, `reason`, `metadata`, `createdAt`, index `{ createdAt: -1 }` & `{ action: 1, createdAt: -1 }`).
  - Tạo `backend/services/auditLogService.js`:
    - `recordAdminAction()` (có guard `mongoose.connection.readyState === 1` để không ảnh hưởng unit test mock).
    - `getAuditLogs({ action, page, limit })`.
    - `getAdminPosts({ q, page, limit })` hỗ trợ tìm kiếm Tiếng Việt không dấu.
    - `deletePostAsAdmin({ postId, adminUserId, reason })` xóa bài + dọn comment/notification/bookmarks/Cloudinary và ghi AuditLog.
  - Cập nhật `adminService.js`: tự động ghi `AuditLog` khi xử lý report (`resolve_report`/`dismiss_report`/`delete_post`/`suspend_user`), cấp/gỡ tích xanh (`verify_user`/`unverify_user`) và khóa/mở khóa tài khoản (`suspend_user`/`unsuspend_user`).
  - Endpoints mới (bảo vệ bằng `authMiddleware + adminAuth`): `GET /api/admin/posts`, `DELETE /api/admin/posts/:id`, `GET /api/admin/audit-logs`.
- **Frontend:**
  - Tạo `frontend/src/pages/AdminPage/AdminPostsTab.tsx` và `AdminAuditLogTab.tsx`, gắn 2 tab mới (**Bài viết** & **Nhật ký kiểm duyệt**) vào `Admin.tsx` (giữ `Admin.tsx` ~555 dòng ≤ 600).

### 2.5 Task D2 — Bản Nháp (`Drafts`) & Lên Lịch Đăng Bài (`Scheduled Posts`)
- **Backend:**
  - `backend/models/Post.js`: thêm `status: 'published' | 'draft' | 'scheduled'` (mặc định `'published'`), `scheduledAt: Date | null`, compound index `{ status: 1, scheduledAt: 1 }` & `{ user: 1, status: 1, createdAt: -1 }`.
  - Tạo `backend/services/post/postSchedulerService.js`:
    - `publishDueScheduledPosts()` chuyển trạng thái nguyên tử (`findOneAndUpdate({ _id, status: 'scheduled' }, ...)`) đảm bảo **idempotent 100%**, cập nhật `createdAt = now` và kích hoạt thông báo `@mention` đúng lúc xuất bản.
    - `triggerOpportunisticPublish()` quét cơ hội mỗi 60 giây trên feed live (tắt trong `NODE_ENV=test` và khi DB chưa kết nối).
    - `getMyDraftsAndScheduled(userId)` & `publishPostNow({ postId, userId })`.
  - **Cam kết Zero-Leak (Chống rò rỉ 100%)**: Áp dụng bộ lọc `{ status: { $nin: ['draft', 'scheduled'] } }` (tương thích ngược bản ghi cũ thiếu `status`) xuyên suốt `postFeedService.js` (Feed + Hashtag + Trending Tags), `searchService.js` (Posts + Hashtags), `postCrudService.js` (`getPostsByUserId`, `getAllPosts`, `getSinglePostById` trả `404` nếu không phải chủ bài).
  - Endpoints mới: `GET /api/posts/mine/drafts`, `POST /api/posts/:id/publish-now`, `POST /api/posts/internal/publish-scheduled` (bảo vệ bằng `cronAuth` tái sử dụng `CRON_SECRET`).
- **Frontend:**
  - Tách `PostPollCreator.tsx` và tạo `PostScheduleBar.tsx` giúp `CreatePostModal.tsx` gọn (~560 dòng ≤ 600), bổ sung tự lưu/khôi phục nháp cục bộ theo `userId` (`localStorage`), nút **Lưu nháp** và chọn **Hẹn giờ đăng** (`datetime-local`).
  - Tạo `frontend/src/pages/ProfilePage/components/ProfileDraftsPanel.tsx` gắn vào tab **Nháp** (chỉ hiện với chủ trang cá nhân) cho phép **Đăng ngay** hoặc **Xóa**, đồng thời hiển thị ổ khóa thông báo rõ ràng khi xem trang cá nhân riêng tư bị giới hạn (`isPrivateRestricted`).

---

## 3. Danh Mục API Mới Bổ Sung (Swagger: 110 Paths / 13 Domains)

| Nhóm | Method | Endpoint | Middleware | Mô Tả |
| :---: | :---: | :--- | :--- | :--- |
| **C1** | `GET / PATCH` | `/api/users/notification-preferences` | `authMiddleware` | Đọc / cập nhật 6 tùy chọn nhận thông báo |
| **C2** | `GET` | `/api/utils/link-preview?url=...` | `authMiddleware` | Trích xuất OpenGraph card chống SSRF (cache 15m) |
| **C3.1** | `PATCH` | `/api/users/privacy` | `authMiddleware` | Bật/tắt tài khoản riêng tư |
| **C3.1** | `GET` | `/api/users/follow-requests` | `authMiddleware` | Danh sách yêu cầu theo dõi chờ duyệt |
| **C3.1** | `POST` | `/api/users/follow-requests/:requesterId/accept\|reject` | `authMiddleware` | Chấp nhận / từ chối yêu cầu theo dõi |
| **C3.2** | `POST` | `/api/users/2fa/setup` | `authMiddleware` | Khởi tạo TOTP secret & `otpauth://` URI |
| **C3.2** | `POST` | `/api/users/2fa/verify-enable` | `authMiddleware` | Xác nhận mã 6 số, kích hoạt 2FA & trả 8 Backup Codes |
| **C3.2** | `POST` | `/api/users/2fa/disable` | `authMiddleware` | Tắt 2FA bằng mật khẩu hoặc mã TOTP |
| **C3.2** | `POST` | `/api/users/login/2fa` | `authLimiter` | Hoàn tất đăng nhập bước 2 bằng TOTP / Backup Code |
| **C3.3** | `DELETE` | `/api/users/me` | `authMiddleware` | Tự xóa tài khoản & dọn sạch dữ liệu + Cloudinary |
| **D1** | `GET` | `/api/admin/posts` | `authMiddleware`, `adminAuth` | Tìm kiếm & duyệt bài viết trực tiếp |
| **D1** | `DELETE` | `/api/admin/posts/:id` | `authMiddleware`, `adminAuth` | Admin xóa trực tiếp bài viết kèm lý do & ghi AuditLog |
| **D1** | `GET` | `/api/admin/audit-logs` | `authMiddleware`, `adminAuth` | Tra cứu nhật ký kiểm duyệt (lọc theo `action`) |
| **D2** | `GET` | `/api/posts/mine/drafts` | `authMiddleware` | Lấy danh sách bản nháp & bài hẹn giờ của chính mình |
| **D2** | `POST` | `/api/posts/:id/publish-now` | `authMiddleware` | Xuất bản ngay bài viết nháp / hẹn giờ |
| **D2** | `POST` | `/api/posts/internal/publish-scheduled` | `cronAuth` | Cron tự động xuất bản bài hẹn giờ đã đến hạn |

---

## 4. Kết Quả Kiểm Định Toàn Vẹn & Hồi Quy (Verification Matrix)

Toàn bộ lệnh xác minh được chạy trên môi trường cục bộ với `mongodb-memory-server` cô lập (**0 thao tác chạm vào Production MongoDB Atlas `/ecommunity`**):

| Cổng Kiểm Định | Lệnh Thực Thi | Kết Quả |
| :--- | :--- | :---: |
| **Backend Syntax** | `npm run harness:syntax` | ✅ **121 / 121** file JS hợp lệ |
| **Architecture & File Budget** | `npm run harness:arch` | ✅ **0 lỗi, 0 cảnh báo** (100% file ≤ 600 dòng, layering chuẩn) |
| **Env Sync** | `npm run harness:env` | ✅ Đồng bộ (BE: **33** keys, FE: **14** keys) |
| **Swagger OpenAPI Sync** | `npm run harness:swagger` | ✅ **110 paths** phủ **13 API domains** |
| **Prettier Format Check** | `npm run format:check` | ✅ **100% PASS** |
| **ESLint (BE + FE)** | `npm run lint` | ✅ **0 errors, 0 warnings** |
| **Backend Jest (Unit + Integration)** | `npm run test:backend` | ✅ **14/14 suites — 90/90 tests PASS** (`phase18-group-c`: 6 tests, `phase19-group-d`: 2 tests, cùng 12 suite cũ 100% xanh) |
| **Frontend Vitest** | `npm run test:frontend` | ✅ **14/14 files — 37/37 tests PASS** (gồm `notificationStore.phase18.test.ts` mới) |
| **Frontend Production Build** | `npm run build:frontend` | ✅ `tsc && vite build` **0 lỗi, 0 cảnh báo chunk > 500 kB** (3.79s) |
| **Playwright Chrome E2E** | Isolated in-memory stack (`5055`/`3055`) | ✅ **6/6 tests PASS** (29.7s, `0 pageErrors`, `0px overflow` Desktop 1440 & Mobile 390) |
| **Graphify Knowledge Graph** | `graphify update .` | ✅ **2,106 nodes · 4,935 edges · 117 communities** |

---

## 5. Lưu Ý Vận Hành Production (Render + Vercel + Cron)

1. **Biến môi trường tùy chọn trên Render:**
   - `TWO_FACTOR_ENCRYPTION_KEY`: Khóa 32-byte/passphrase riêng để mã hóa AES-256-GCM cho `twoFactorSecret`. Nếu chưa khai báo, hệ thống tự động dẫn xuất an toàn từ `ACCESS_TOKEN_SECRET` (khuyến nghị đặt cố định trên Render nếu muốn xoay `ACCESS_TOKEN_SECRET` độc lập về sau).
2. **Cron Job xuất bản bài hẹn giờ (`Task D2`):**
   - Tận dụng luôn `CRON_SECRET` đã cấu hình cho Story Cleanup (`Task A3`), có thể tạo thêm 1 job miễn phí trên `cron-job.org` gọi `POST https://ecommunity-backend.onrender.com/api/posts/internal/publish-scheduled` kèm header `x-cron-secret: <CRON_SECRET>` mỗi **5 phút**.
   - Ngoài ra, backend cũng tự kích hoạt `triggerOpportunisticPublish()` mỗi 60 giây khi có lưu lượng tải News Feed nên bài hẹn giờ vẫn được tự đăng kể cả khi chưa cài cron ngoài.
3. **Không cần migration DB thủ công:** Tất cả trường mới (`notificationPreferences`, `isPrivateAccount`, `followRequests`, `twoFactorEnabled`, `linkPreview`, `status`, `scheduledAt`) đều có giá trị mặc định tương thích ngược 100% với toàn bộ bản ghi hiện có trên Production `/ecommunity`.
