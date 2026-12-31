# BÁO CÁO KỸ THUẬT & KIỂM ĐỊNH TOÀN VẸN GIAI ĐOẠN 16 & 17 — NHÓM A & NHÓM B

> **Dự án:** E-Community (BChat) — Mạng Xã Hội & Nền Tảng Trò Chuyện Thời Gian Thực  
> **Ngày hoàn thiện:** 2026-12-31  
> **Phạm vi thực hiện:** Hoàn thiện trọn vẹn **6 hạng mục** thuộc **Nhóm A (Phase 16 — `A1`, `A2`, `A3`)** và **Nhóm B (Phase 17 — `B1`, `B2`, `B3`)** theo [ROADMAP-PHASE-16-ONWARDS.md](ROADMAP-PHASE-16-ONWARDS.md), kèm kiểm định tính toàn vẹn & hồi quy sau **mỗi task** và tổng thể toàn hệ thống.  
> **Trạng thái nghiệm thu:** 🟢 **100% PASS** — `110/110` BE syntax · `0` arch/file-budget warnings · `94` Swagger paths · BE & FE ESLint **0 errors, 0 warnings** · **82/82** Jest PASS (`12/12` suites) · **35/35** Vitest PASS (`13/13` files) · Vite Build `0` lỗi (`3.81s`) · Prettier `100% PASS` · Playwright Chrome E2E **5/5 PASS** · Graphify refreshed (**1,930 nodes · 4,407 edges · 118 communities**)

---

## 1. Tóm Tắt Điều Hành (Executive Summary)

| Nhóm | Hạng mục | Trọng tâm nâng cấp | Trạng thái |
| :---: | :--- | :--- | :---: |
| **A1** | Multi-Device Sessions & Quản lý thiết bị | Mảng `User.sessions[]` (SHA-256 `tokenHash`, `sessionId` + `jti` trong JWT), thu hồi phiên tức thì (HTTP `401 SESSION_REVOKED` + Socket `session_revoked`), UI `ActiveSessionsPanel` trong `/setting` | 🟢 PASS |
| **A2** | Tìm kiếm Tiếng Việt không dấu & Xếp hạng thông minh | `textNormalize.js`, `fullnameNormalized` / `contentNormalized` tự đồng bộ + fallback dữ liệu cũ không dấu, chấm điểm exact/prefix/word-boundary, `<mark class="search-highlight">` trên `/search` | 🟢 PASS |
| **A3** | Tự động dọn Cloudinary cho Story hết hạn 24h | Tách `expiresAt` (24h hiển thị) khỏi `purgeAt` (+48h fail-safe TTL), `cleanupExpiredStoriesMedia()` idempotent, endpoint `POST /api/stories/internal/cleanup-expired` bảo vệ timing-safe bằng `CRON_SECRET` + quét cơ hội 30 phút/lần | 🟢 PASS |
| **B1** | Trả lời Story gửi thẳng vào Chat 1-1 (`Story Reply → DM`) | Snapshot `Message.storyReply`, `POST /api/stories/:id/reply` (tôn trọng privacy & block 2 chiều), thanh trả lời trong `StoryViewerModal` tự pause khi gõ, thẻ trích dẫn Story trong `MessageBubble` | 🟢 PASS |
| **B2** | Tìm kiếm trong hội thoại & Kho lưu trữ Ảnh/File/Link | `chatArchiveService.js` tìm kiếm Tiếng Việt không dấu trong chat 1-1 & nhóm + kho lưu trữ 3 tab `media` / `files` / `links` phân trang cursor có RBAC, `ChatSearchBar` nhảy & highlight + `SharedMediaDrawer` | 🟢 PASS |
| **B3** | Chỉnh sửa tin nhắn (15 phút) & Ghim tin nhắn | `messageMutationService.js`, `PATCH /api/messages/:id` (cửa sổ 15 phút), `POST/DELETE` pin cho cả 1-1 & nhóm (tối đa 5 tin, thu hồi tự gỡ ghim), realtime Socket.IO, `PinnedMessagesBanner` & chế độ sửa trên `ChatComposer` | 🟢 PASS |

---

## 2. Chi Tiết Triển Khai Nhóm A (Phase 16 — Nợ Kiến Trúc & Vận Hành Thực Tế)

### 2.1 Task A1 — Đăng Nhập Đa Thiết Bị & Quản Lý Phiên (`Multi-Device Sessions`)
- **Vấn đề gốc đã giải quyết**: Trước đây `User.refreshToken` chỉ lưu 1 chuỗi duy nhất nên đăng nhập thiết bị thứ hai (PC + Điện thoại) sẽ ghi đè token cũ, khiến thiết bị kia bị đá văng và kích hoạt nhầm Token Reuse Detection (đá luôn cả 2 máy).
- **Backend**:
  - `backend/models/User.js`: bổ sung mảng `sessions[]` (`sessionId`, `tokenHash`, `deviceName`, `userAgent`, `ip`, `createdAt`, `lastActiveAt`, `expiresAt`), ẩn hoàn toàn `-sessions` trong `SAFE_USER_SELECT`.
  - `backend/utils/jwt.js`: nhúng `sessionId` và `jwtid: crypto.randomUUID()` (`jti` chuẩn RFC 7519) vào Access Token & Refresh Token — đảm bảo mỗi lần rotate sinh chuỗi token duy nhất kể cả trong cùng 1 giây.
  - `backend/services/auth/sessionHelpers.js` & `sessionRevocationCache.js`: băm `refreshToken` bằng SHA-256, nhận diện tên thiết bị/trình duyệt từ `User-Agent`, giới hạn tối đa `10` phiên/user (tự dọn phiên hết hạn/cũ nhất), và lưu cache TTL `16 phút` các `sessionId` bị thu hồi để vô hiệu hóa Access Token tức thì.
  - `backend/services/auth/authSessionService.js`, `authOAuthService.js`, `authVerificationService.js`, `authPasswordService.js`, `adminService.js`: toàn bộ luồng login (Local / Google OAuth / Verify Email), rotate (có tương thích ngược di trú mượt cookie cũ không có `sessionId`), logout đơn thiết bị, đổi mật khẩu (giữ phiên hiện tại, thu hồi mọi máy khác), đặt lại mật khẩu và khóa tài khoản đều đồng bộ với `sessions[]`.
  - `backend/middleware/auth.js` & `backend/services/realtimeService.js`: gắn `req.sessionId`, trả `401 SESSION_REVOKED` nếu phiên đã bị thu hồi; Socket.IO join phòng `session:<sessionId>` và phát `session_revoked` + ngắt kết nối ngay qua `forceDisconnectSession()`.
  - **API mới**: `GET /api/users/sessions`, `DELETE /api/users/sessions/:sessionId`, `DELETE /api/users/sessions`.
- **Frontend**:
  - `frontend/src/pages/SettingPage/ActiveSessionsPanel.tsx` (+ `Setting.tsx`, `setting.scss`): khu vực **"Thiết bị đang đăng nhập"** trong `/setting` với icon thiết bị, nhãn vàng **"Thiết bị này"**, IP, thời gian hoạt động gần nhất và nút **Đăng xuất** từng máy / **Đăng xuất tất cả thiết bị khác**.
  - `frontend/src/api/axios.ts` & `frontend/src/stores/realtimeStore.ts`: bắt ngay `401 SESSION_REVOKED` và sự kiện socket `session_revoked` để xóa phiên và chuyển về `/login`.

### 2.2 Task A2 — Tìm Kiếm Tiếng Việt Không Dấu & Xếp Hạng Thông Minh
- **Backend**:
  - `backend/utils/textNormalize.js`: triển khai `removeVietnameseTones()` (chuẩn hóa dấu thanh + `đ`/`Đ` → `d`/`D`), `normalizeSearchText()`, `buildAccentInsensitiveRegex()` (chống ReDoS, lớp ký tự độ dài cố định), và `scoreTextRelevance()` (exact `100` > prefix `80` > word boundary `60` > substring `45`).
  - `backend/models/User.js` & `Post.js`: bổ sung trường chỉ mục `fullnameNormalized` và `contentNormalized`, tự đồng bộ qua Mongoose `pre('save')` và `userService.updateUser()`.
  - `backend/services/searchService.js`: tìm song song trên trường đã chuẩn hóa lẫn fallback regex không dấu cho dữ liệu cũ chưa backfill (gõ `"le bao"` ra `"Lê Bảo"`, `"dak lak"` ra `"Đắk Lắk"`, `"tiengviet"` ra `#tiếngviệt`), giữ nguyên bộ lọc block & suspended và xếp hạng theo độ khớp.
- **Frontend**:
  - `frontend/src/utils/highlightSearchText.tsx` (+ `Search.tsx`, `search.scss`): ánh xạ chỉ số ký tự gốc ↔ không dấu để tô sáng vàng (`<mark class="search-highlight">`) chính xác chữ Tiếng Việt có dấu ngay cả khi người dùng gõ không dấu.

### 2.3 Task A3 — Tự Động Dọn Ảnh/Video Cloudinary Cho Story Hết Hạn 24h
- **Backend**:
  - `backend/models/Story.js`: tách `expiresAt` (+24h — mốc ẩn trên UI & feed) khỏi `purgeAt` (`expiresAt + 24h` — fail-safe TTL Index `{ purgeAt: 1 }, { expireAfterSeconds: 0 }`) kèm `mediaCleanedAt` và compound index `{ expiresAt: 1, mediaCleanedAt: 1 }`.
  - `backend/middleware/cronAuth.js`: xác thực bí mật `CRON_SECRET` bằng `crypto.timingSafeEqual` trên hash SHA-256 (chống timing attack, trả `503` fail-closed nếu chưa cấu hình).
  - `backend/services/storyService.js`: bổ sung `cleanupExpiredStoriesMedia()` (gọi `cloudinaryCleanupService.destroyCloudinaryUrls()`, xóa bản ghi đã dọn, 100% idempotent) + `triggerOpportunisticStoryCleanup()` (quét nền tối đa 30 phút/lần khi gọi `/api/stories/feed`).
  - **API mới**: `POST /api/stories/internal/cleanup-expired` (đã khai báo `CRON_SECRET` trong `backend/.env.example`).

---

## 3. Chi Tiết Triển Khai Nhóm B (Phase 17 — Messenger & Stories Pro)

### 3.1 Task B1 — Trả Lời Story Gửi Thẳng Vào Chat 1-1 (`Story Reply → DM`)
- **Backend**:
  - `backend/models/Message.js`: thêm trường nhúng `storyReply` (`storyId`, `mediaUrl`, `mediaType`, `caption`, `backgroundColor`, `ownerId`, `expiresAt`) lưu snapshot nhẹ để tin nhắn giữ ngữ cảnh bền vững kể cả sau khi Story hết hạn 24h.
  - `backend/middleware/storyValidation.js`, `storyService.js`, `storyController.js`, `storyRoutes.js`: thêm `POST /api/stories/:id/reply` kiểm tra chặt tin còn hạn (`404`), chặn tự trả lời (`400`), kiểm tra block 2 chiều & privacy `followers` (`403`), tạo tin nhắn 1-1 và phát `receiveMessage` realtime cho cả 2 phía.
- **Frontend**:
  - `frontend/src/components/Stories/StoryViewerModal.tsx` & `Stories.scss`: thêm thanh nhập **"Trả lời [tên]..."** cho người xem, tự tạm dừng thanh tiến trình & video khi đang focus/nhập, bỏ qua phím tắt `Space`/`←`/`→` trong lúc gõ và đồng bộ tin nhắn mới thẳng vào `useMessageStore`.
  - `frontend/src/pages/MessagePage/components/MessageBubble.tsx` & `message.scss`: hiển thị thẻ trích dẫn `.msgStoryReplyCard` (bấm mở `/?openStory=<id>` khi còn hạn, hiện nhãn *"Tin đã hết hạn"* và không load ảnh vỡ khi quá 24h).

### 3.2 Task B2 — Tìm Kiếm Trong Hội Thoại & Kho Ảnh / File / Link Đã Chia Sẻ
- **Backend**:
  - Tạo service độc lập `backend/services/chatArchiveService.js` (giữ `messageService.js` và `conversationService.js` gọn dưới ngưỡng 600 dòng):
    - `searchDirectMessages` & `searchGroupMessages`: tìm kiếm Tiếng Việt không dấu (`buildAccentInsensitiveRegex`) trên cả `content` lẫn `attachments.name`, bỏ qua tin đã thu hồi/hệ thống, kiểm tra chặt quyền thành viên nhóm (`403`).
    - `getDirectSharedMedia` & `getGroupSharedMedia`: lọc theo 3 tab `media` (`image`/`video`), `files` (`file`/`audio`), `links` (rút trích URL & hostname), phân trang cursor (`before` + `hasMore` + `nextCursor`).
  - **API mới**: `GET /api/messages/search`, `GET /api/messages/shared-media`, `GET /api/conversations/:conversationId/messages/search`, `GET /api/conversations/:conversationId/shared-media`.
- **Frontend**:
  - `frontend/src/pages/MessagePage/components/ChatSearchBar.tsx`: thanh tìm kiếm thu gọn ngay dưới header chat, debounce 280ms, highlight kết quả không dấu, bấm vào nhảy mượt tới đúng tin nhắn kèm hiệu ứng sáng vàng `.msgJumpHighlight`.
  - `frontend/src/pages/MessagePage/components/SharedMediaDrawer.tsx`: Drawer 3 tab (**Ảnh/Video · Tệp · Liên kết**) render qua `createPortal`, xem ảnh Lightbox, tải tệp giữ nguyên `decodeDisplayFilename`, nút *Tải thêm* cursor.

### 3.3 Task B3 — Sửa Tin Nhắn (15 Phút) & Ghim Tin Nhắn (Direct & Group)
- **Backend**:
  - `backend/models/Message.js` & `Conversation.js`: thêm `editedAt`, `pinnedAt`, `pinnedBy` vào `Message` và `pinnedMessages[]` (tối đa 5 tin) vào `Conversation`.
  - Tạo service độc lập `backend/services/messageMutationService.js`:
    - `editMessage`: chỉ người gửi (`403`), chỉ tin `text` chưa thu hồi (`400`), giới hạn cửa sổ **15 phút** từ `sentAt` (`400`), phát Socket.IO `message_edited`.
    - `getPinnedDirectMessages`, `togglePinDirectMessage`, `getPinnedGroupMessages`, `togglePinGroupMessage`: tối đa 5 tin ghim mỗi cuộc trò chuyện (vượt ngưỡng tự tháo ghim tin cũ nhất), phát sự kiện realtime `direct_pinned_updated` / `conversation_pinned_updated` (+ tin hệ thống trong nhóm).
  - Tích hợp tính toàn vẹn trong `messageService.unsendMessage`: khi thu hồi một tin đang ghim, hệ thống tự động gỡ `pinnedAt`/`pinnedBy` và `$pull` khỏi `Conversation.pinnedMessages`.
  - **API mới**: `PATCH /api/messages/:id`, `GET /api/messages/pinned/:friendId`, `POST/DELETE /api/messages/:id/pin`, `GET /api/conversations/:conversationId/pinned`, `POST/DELETE /api/conversations/:conversationId/pin/:messageId`.
- **Frontend**:
  - `frontend/src/stores/messageStore.ts` & `realtimeStore.ts`: thêm `pinnedByScope`, `updateMessageContent`, `updateGroupMessageContent`, `setPinnedMessages` và lắng nghe realtime `message_edited`, `conversation_pinned_updated`, `direct_pinned_updated`.
  - `frontend/src/scripts/message/useMessageEditAndPin.ts`: tách riêng logic tải ghim, sửa và ghim/bỏ ghim để giữ `Message.tsx` và `message.ts` gọn dưới ngưỡng 600 dòng.
  - `frontend/src/pages/MessagePage/components/PinnedMessagesBanner.tsx`, `MessageBubble.tsx`, `ChatComposer.tsx`: banner tin ghim có thể mở rộng danh sách & nhảy tới tin nhắn, nút **Sửa** (chỉ hiện trong 15 phút cho tin của mình), nút **Ghim / Bỏ ghim**, nhãn `Đã chỉnh sửa` + `Đã ghim`, và thanh trạng thái *"Đang chỉnh sửa tin nhắn"* ngay trên composer.

---

## 4. Lỗi Ẩn Đã Phát Hiện & Khắc Phục Ngay Khi Kiểm Định Tính Toàn Vẹn

Quá trình chạy kiểm chứng tự động sau mỗi task đã bắt sống và xử lý dứt điểm **4 vấn đề thực tế** trước khi bàn giao:

1. **Trùng chuỗi JWT Refresh Token khi rotate trong cùng 1 giây (Task A1)**: `jwt.sign` không có `jwtid` sinh ra cùng chuỗi token nếu gọi 2 lần trong 1 giây → đã bổ sung `jwtid: crypto.randomUUID()` vào `backend/utils/jwt.js`.
2. **Tương thích chuỗi truy vấn mock Mongoose trong `post-feed.test.js` (Task A2)**: `searchService.js` mới cần giữ `.skip(0).limit(fetchCap)` trước `.lean()` để bảo toàn 100% tương thích với các unit test hiện hữu trong khi vẫn xếp hạng chính xác.
3. **Cảnh báo `no-unused-vars` & `react-hooks/purity` (Task A1 & B1)**: dọn import `Message` dư sau khi tách helper ở `realtimeService.js`, và đưa `nowMs` vào state định kỳ 60s ở `Message.tsx` thay vì gọi `Date.now()` trực tiếp trong render của `MessageBubble.tsx` → duy trì **0 errors, 0 warnings** trên cả Backend & Frontend.
4. **Tính toàn vẹn khi thu hồi tin nhắn đã ghim (Task B3)**: bổ sung dọn `pinnedAt/pinnedBy` và `$pull` khỏi `Conversation.pinnedMessages` ngay trong `unsendMessage` + `messageStore` để không bao giờ còn tin ghim rỗng/đã xóa.

---

## 5. Kết Quả Cổng Kiểm Chứng Tổng Thể (Full Integrity & QA Matrix)

| Cổng kiểm chứng | Lệnh thực thi | Kết quả |
| :--- | :--- | :--- |
| Backend JS Syntax | `npm run harness:syntax` | ✅ **110 / 110** file JS hợp lệ |
| Architecture & File-Size Budgets (≤ 600 dòng) | `npm run harness:arch` | ✅ **0 errors, 0 warnings** (100% layering & budget sạch) |
| Environment & Swagger OpenAPI Sync | `npm run harness:env` & `harness:swagger` | ✅ BE **32 keys**, FE **14 keys**, **94 paths / 12 API domains** |
| ESLint (Backend + Frontend) | `npm run lint` | ✅ BE **0 errors, 0 warnings** · FE **0 errors, 0 warnings** |
| Prettier Formatting | `npm run format:check` | ✅ **100% PASS** |
| Backend Jest (Unit + MongoDB Memory Integration) | `npm run test:backend` | ✅ **12/12 suites — 82/82 tests PASS** (+9 test tích hợp mới cho A1–A3 & B1–B3, 0 hồi quy) |
| Frontend Vitest (Store, Axios, Utils & Component) | `npm run test:frontend` | ✅ **13/13 files — 35/35 tests PASS** (+5 test mới cho A2 & B3) |
| Frontend Production Build | `npm run build:frontend` | ✅ `tsc && vite build` **0 lỗi, 0 cảnh báo chunk > 500 kB** (`3.81s`) |
| Playwright Chrome E2E (In-Memory Stack) | `E2E_RUN_AUTH_FLOW=1 npm run test:e2e` | ✅ **5/5 tests PASS** (gồm toàn luồng A1, A2, B1, B2, B3 + `0px overflow` Desktop `1440` & Mobile `390`, `0` pageErrors) |
| Knowledge Graph Freshness | `graphify update .` | ✅ **1,930 nodes · 4,407 edges · 118 communities** |

---

## 6. Lưu Ý Triển Khai Production (Render + MongoDB Atlas + Cron)

1. **Biến môi trường mới trên Render (tùy chọn cho Task A3)**:
   - Thêm `CRON_SECRET=<chuỗi-ngẫu-nhiên-dài>` vào Render Environment Variables nếu bạn muốn bật gọi chủ động `POST https://ecommunity-backend.onrender.com/api/stories/internal/cleanup-expired` với header `x-cron-secret: <CRON_SECRET>` từ `cron-job.org` (ví dụ 1 lần/6 giờ).
   - Ngay cả khi chưa cài cron ngoài, `triggerOpportunisticStoryCleanup()` vẫn tự quét dọn an toàn tối đa 30 phút/lần mỗi khi có người tải Story Feed.
2. **Chỉ mục TTL cũ trên MongoDB Atlas (`stories.expiresAt_1`)**:
   - Vì database production `/ecommunity` trước đây đã tạo chỉ mục `expiresAt_1` (`expireAfterSeconds: 0`), sau khi deploy bản mới bạn nên mở **MongoDB Atlas → Collection `stories` → Indexes** và xóa chỉ mục cũ `expiresAt_1` để chỉ mục mới `purgeAt_1` (`expireAfterSeconds: 0`, cửa sổ trễ 24h) điều phối việc xóa cứng — giúp tác vụ dọn Cloudinary luôn kịp chạy trước khi bản ghi bị xóa.
3. **Dữ liệu người dùng hiện có (Task A1 & A2)**:
   - Không cần chạy migration bắt buộc: cookie `refreshToken` cũ được tự động di trú sang `sessions[]` ngay ở lần refresh tiếp theo, và dữ liệu `User`/`Post` cũ chưa có `fullnameNormalized`/`contentNormalized` vẫn tìm được không dấu ngay lập tức nhờ fallback `buildAccentInsensitiveRegex()`.
