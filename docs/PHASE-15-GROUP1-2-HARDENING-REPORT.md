# BÁO CÁO KỸ THUẬT & KIỂM THỬ GIAI ĐOẠN 15 — PRODUCTION HARDENING, ZERO LINT WARNINGS & CI E2E AUTOMATION

> **Dự án**: E-Community (BChat)  
> **Ngày hoàn thiện**: 2026-12-31  
> **Phạm vi thực hiện**: Hoàn thiện trọn vẹn **Nhóm 1** (*Production Hardening & Cloud Hygiene*) và **Nhóm 2** (*Zero ESLint Warnings, CI Playwright E2E Gate & Perceived Performance*), kèm kiểm định toàn luồng (**Checkpoint 1** sau Nhóm 1 và **Checkpoint 2** sau Nhóm 2).  
> **Trạng thái nghiệm thu**: 🟢 **100% PASS** — `0` ESLint errors/warnings (BE + FE) · `73/73` Jest PASS · `30/30` Vitest PASS · `4/4` Playwright CI E2E PASS · `15/15` Chrome Full-Flow QA PASS · `36/36` Viewport/Zoom `0px overflow` · `0` Page Errors

---

## 1. Tóm Tắt Nhóm 1 — Production Hardening & Cloud Hygiene

### 1.1 Tách Database Local Dev (`/ecommunity_dev`) Khỏi Production Atlas (`/ecommunity`)
- **Chuyển `MONGO_URI` local** trong `backend/.env` từ `/ecommunity` sang `/ecommunity_dev` (cùng cụm MongoDB Atlas M0 miễn phí, không phát sinh chi phí) trong khi Render Production giữ nguyên `/ecommunity`.
- **Cập nhật mẫu cấu hình** `backend/.env.example` mặc định sử dụng `/ecommunity_dev`.
- **Gia cố khóa an toàn trong `backend/scripts/seed.js`**: tự động tách tên DB từ `MONGO_URI` và **từ chối tuyệt đối (`exit 1`)** nếu phát hiện DB đích là `ecommunity` (production) mà không truyền cờ `--allow-prod`, đồng thời chỉ cho phép seed không cần `--force` với DB local hoặc hậu tố `_dev` / `_test`.

### 1.2 Khóa Tài Khoản Tức Thì (Instant Account Suspension Enforcement — HTTP + Socket.IO)
Trước đây, khi Admin khóa tài khoản (`isSuspended = true`), người dùng đang online vẫn có thể gọi API và nhắn tin thêm tối đa 15 phút cho tới khi Access Token hết hạn. Hệ thống hiện đã khóa tức thì ở mọi tầng:
- **`backend/services/suspensionGuard.js`**: bộ nhớ đệm TTL gọn nhẹ (`30s` cho active, `15m` cho suspended) kiểm tra trạng thái `isSuspended` nhanh với chi phí DB cực thấp; cung cấp `markUserSuspended()`, `markUserActive()`, `isUserSuspended()` (có guard `mongoose.connection.readyState === 1` để an toàn trong unit test).
- **`backend/middleware/auth.js`**: mọi request đã xác thực đều qua `isUserSuspended(userId)` — lập tức từ chối bằng `403 Forbidden` kèm `{ code: 'ACCOUNT_SUSPENDED' }` ngay cả khi Access Token vẫn còn hạn.
- **`backend/services/realtimeService.js`**:
  - Chặn kết nối mới ngay tại Socket.IO handshake middleware nếu user bị khóa.
  - Bổ sung `forceDisconnectUser(userId, reason)`: phát sự kiện `account_suspended` tới phòng riêng của người dùng và gọi `io.in(room).disconnectSockets(true)` ngắt toàn bộ phiên đang online.
  - Tách bộ điều phối upgrade `/peerjs` & `/socket.io` sang `backend/services/realtime/realtimeHelpers.js` để giữ `realtimeService.js` gọn dưới ngưỡng `600` dòng.
- **`backend/services/adminService.js`**: `toggleUserSuspended()` và `resolveReport('suspend_user')` cập nhật ngay `suspensionGuard` và gọi `forceDisconnectUser()`.
- **Frontend (`frontend/src/stores/realtimeStore.ts` & `frontend/src/api/axios.ts`)**: lắng nghe sự kiện socket `account_suspended` và mã lỗi HTTP `403 ACCOUNT_SUSPENDED` → hiển thị toast cảnh báo, xóa phiên đăng nhập ngay lập tức (không retry refresh token) và điều hướng về `/login`.

### 1.3 Dọn Ảnh/Video Mồ Côi Trên Cloudinary (Orphan Media Cleanup)
- Tạo dịch vụ **`backend/services/cloudinaryCleanupService.js`**:
  - `extractCloudinaryAsset(url)`: bóc tách chính xác `publicId` và `resourceType` (`image` / `video` / `raw`) từ URL Cloudinary có transform/version; tự bỏ qua URL ngoài Cloudinary, data URI hoặc rỗng.
  - `destroyCloudinaryUrls(urls)`: xóa file an toàn theo cơ chế fire-and-forget không làm chậm phản hồi HTTP và tự no-op trong môi trường test (`NODE_ENV === 'test'`).
- Gắn tự động vào **4 luồng vòng đời dữ liệu**:
  1. `backend/services/post/postCrudService.js` (`deletePost`) — xóa toàn bộ ảnh & video của bài viết khi chủ bài xóa.
  2. `backend/services/storyService.js` (`deleteStory`) — xóa ảnh/video của Story 24h khi chủ tin xóa.
  3. `backend/services/userService.js` (`updateUser`) — xóa ảnh `avatar` / `coverImage` cũ khi người dùng tải ảnh mới thay thế.
  4. `backend/services/adminService.js` (`resolveReport('delete_post')`) — dọn sạch media khi Admin xóa bài viết vi phạm.

### 1.4 Sentry Vite Source Maps (Opt-In An Toàn Trên Vercel)
- Cài đặt `@sentry/vite-plugin` (`devDependencies` của `frontend/`) và tích hợp vào **`frontend/vite.config.ts`**:
  - Chỉ bật khi build production có đủ 3 biến môi trường `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (khai báo đầy đủ trong `frontend/.env.example`).
  - Xuất `build.sourcemap = 'hidden'` và cấu hình `filesToDeleteAfterUpload: ['dist/**/*.map']` để **tự xóa sạch file `.map` sau khi upload lên Sentry** — người dùng trên trình duyệt không bao giờ thấy mã nguồn gốc, còn Dashboard Sentry hiển thị chính xác từng dòng TypeScript.

### 1.5 Bộ Kiểm Thử Mới Cho Nhóm 1 (`backend/tests/group1-hardening.test.js`)
- Bổ sung 3 test cases xác minh: (1) `extractCloudinaryAsset` cho image/video/raw & non-Cloudinary URLs, (2) `destroyCloudinaryUrls` an toàn trong môi trường test, và (3) `authMiddleware` lập tức trả `403 ACCOUNT_SUSPENDED` cho user bị khóa dù có Access Token hợp lệ.

---

## 2. Tóm Tắt Nhóm 2 — Zero ESLint Warnings, CI E2E Gate & Perceived Performance

### 2.1 Dọn Sạch 33/33 Cảnh Báo ESLint Frontend (`0 errors, 0 warnings`)
Toàn bộ **33 cảnh báo ESLint** rải rác trên 19 file Frontend đã được xử lý triệt để theo chuẩn **React 19 + Fast Refresh** (không dùng comment `eslint-disable`):
- **Tách 10 export phi-component ra module riêng** để tối ưu Vite Fast Refresh:
  - `EmojiPicker/emojiUtils.ts` (`insertEmojiAtCursor`)
  - `MentionAutocomplete/useMentionAutocomplete.ts` (`useMentionAutocomplete` + `MentionUserItem`)
  - `Post/commentTreeUtils.ts` (5 hàm thuần xử lý cây bình luận)
  - `Post/postConstants.ts` (`formatPollRemaining`, `copyTextToClipboard`)
  - `hooks/useAuth.ts` (tách `useAuth` khỏi `contexts/AuthContext.tsx`, cập nhật toàn bộ 18 file gọi)
  - `contexts/webrtc/webrtcContextInstance.ts` + `hooks/useWebRTC.ts` (tách context & hook khỏi `WebRTCContext.tsx`)
  - `Post/usePostSafetyActions.ts` (giữ `Post.tsx` gọn `559` dòng, dưới ngưỡng `600`)
- **Chuẩn hóa 23 cảnh báo React Hooks (`set-state-in-effect`, `exhaustive-deps`, `preserve-manual-memoization`)** trên `GlobalCallOverlay.tsx`, `GoogleLoginButton.tsx`, `useMentionAutocomplete.ts`, `Post.tsx`, `usePostComments.ts`, `usePeerSession.ts`, `Admin.tsx`, `Changeprofile.tsx`, `HashtagPage.tsx`, `PostDetailPage.tsx`, `Profile.tsx`, `Register.tsx`, `Setting.tsx`, `scripts/profile.ts` bằng các mẫu React 19 chính thống:
  - Trạng thái dẫn xuất (`derived loading/tab state` theo `loadedId !== targetId`) thay cho `setIsLoading(true)` đồng bộ trong `useEffect`.
  - Đồng bộ props khi đổi đối tượng ngay trong render (`prev*` state adjustment) theo tài liệu React 19.
  - Chuyển fetch danh sách Chặn/Tắt tiếng ở `Setting.tsx` thành event-driven trong `handleToggleSafetyPanel`.
  - Dùng callback ref trong `GoogleLoginButton.tsx` để không khởi tạo lại nút Google GSI sau mỗi lần gõ phím.

### 2.2 Tự Động Hóa Playwright E2E + Cổng Chống Tràn Ngang Trong GitHub Actions CI
- **`scripts/ci/start-e2e-memory-stack.mjs`** (kèm npm script `npm run e2e:backend`): khởi chạy Backend Express + Socket.IO + PeerJS hoàn toàn trên **`mongodb-memory-server`** có seed đầy đủ 4 tài khoản (`alice_admin`, `bob_dev`, `charlie_ux`, `dave_guest`), bài viết, story, group chat, thông báo và báo cáo — **tuyệt đối không chạm MongoDB Atlas thật**.
- **`e2e/smoke.spec.ts`** & **`playwright.config.ts`**: nâng cấp thành bộ kiểm thử **4 kịch bản hồi quy tự động**:
  1. Kiểm tra `/health` và `/health/ready` (`X-Request-Id`, `mongodb`, `redis`, `sentry`).
  2. Khách chưa đăng nhập bị điều hướng về `/login` với Dark Theme và `0px` overflow trên Desktop (`1440`) & Mobile (`390`).
  3. Toàn luồng đã đăng nhập: đăng nhập `alice@bchat.local`, xác nhận cột Liên hệ chỉ hiện bạn bè follow 2 chiều (`Nguyễn Minh Khoa`) + nhóm (`BChat Core Team`) và ẩn người không follow 2 chiều (`Phạm Quốc Hưng`), kiểm tra ảnh `loading="lazy"`, đăng bài mới qua modal, và xác nhận bảng điều khiển Admin + biểu đồ 7 ngày hoạt động với `0` lỗi runtime.
  4. **Cổng chống tràn ngang tự động (`0px horizontal overflow`)** quét qua 5 tuyến chính (`/`, `/alice_admin`, `/message`, `/setting`, `/admin`) trên cả Desktop `1440×900` và Mobile `390×844`.
- **`.github/workflows/ci.yml`**: bổ sung job thứ 4 **`e2e-smoke`** (chạy sau `backend-ci` và `frontend-ci`), tự cài Playwright Chromium, build Frontend, khởi động `start-e2e-memory-stack.mjs` + `vite preview`, chạy `npm run test:e2e` và upload `playwright-report/` nếu có lỗi.

### 2.3 Tối Ưu Perceived Performance, Optimistic UI & Làm Mới Knowledge Graph
- **Lazy Loading & Async Image Decoding (`loading="lazy" decoding="async"`)**: áp dụng đồng bộ lên toàn bộ ảnh bài viết/album/thumbnail lightbox (`PostMediaGallery.tsx`), ảnh bài trích dẫn (`EmbeddedOriginalPost.tsx`), lưới ảnh & media hồ sơ (`Profile.tsx`, `ProfileContentTabs.tsx`), ảnh gợi ý theo dõi & danh sách liên hệ (`Home.tsx`).
- **Chuẩn hóa Optimistic UI + Rollback + Toast phản hồi lỗi**:
  - `Post.tsx`: Like, Bookmark và Repost cập nhật giao diện ngay lập tức, tự hoàn tác trạng thái cũ kèm `toast.error` nếu API thất bại.
  - `Home.tsx` (`handleQuickToggleFollow`) và `scripts/profile.ts` (`handleFollow` / `handleUnfollow`): chuyển sang cập nhật lạc quan tức thì đồng bộ cả `followers` lẫn `authStore.user.following`, tự rollback sạch + báo toast nếu lỗi mạng.
- **Làm mới Graphify Knowledge Graph**: chạy `graphify update .` (0 token cost) — cập nhật đồ thị kiến trúc lên **1,742 nodes · 3,914 edges · 113 communities** (275 files).

---

## 3. Kết Quả Kiểm Định 2 Mốc Checkpoint (Checkpoint 1 & Checkpoint 2)

| Cổng kiểm chứng | Checkpoint 1 (Sau Nhóm 1) | Checkpoint 2 (Sau Nhóm 1 + Nhóm 2) |
| :--- | :---: | :---: |
| `npm run harness:syntax` | ✅ 101/101 JS files | ✅ **101/101** JS files |
| `npm run harness:arch` (Layering + ≤ 600 dòng/file) | ✅ 0 errors, 0 warnings | ✅ **0 errors, 0 warnings** |
| `npm run harness:env` & `harness:swagger` | ✅ BE 31 / FE 14 / 82 paths | ✅ **BE 31 / FE 14 / 82 paths (12 domains)** |
| `npm run lint` — Backend ESLint | ✅ 0 errors, 0 warnings | ✅ **0 errors, 0 warnings** |
| `npm run lint` — Frontend ESLint | ⚠️ 0 errors, 33 warnings | ✅ **0 errors, 0 warnings (Xóa sạch 33/33!)** |
| `npm run test:backend` (Jest + Memory MongoDB) | ✅ 10/10 suites — 73/73 PASS | ✅ **10/10 suites — 73/73 tests PASS** |
| `npm run test:frontend` (Vitest) | ✅ 11/11 files — 30/30 PASS | ✅ **11/11 files — 30/30 tests PASS** |
| `npm run build:frontend` (`tsc && vite build`) | ✅ 0 errors, 0 chunk warnings (4.04s) | ✅ **0 errors, 0 chunk warnings (3.99s)** |
| `npm run format:check` (Prettier) | ✅ 100% PASS | ✅ **100% PASS** |
| Playwright CI Suite (`npm run test:e2e` trên `start-e2e-memory-stack.mjs`) | — | ✅ **4/4 tests PASS (16.0s)** |
| Live Chrome Full-Flow QA (`15` luồng gồm khóa tài khoản 2 người realtime + `36` kiểm tra Viewport/Zoom `1440/1152/1024/960/768/390`) | ✅ 15/15 PASS, 0 overflow | ✅ **15/15 PASS · 36/36 `0px overflow` · 0 off-brand · 0 pageErrors** |
