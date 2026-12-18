# LỘ TRÌNH & THEO DÕI TIẾN ĐỘ PHÁT TRIỂN — GIAI ĐOẠN 5 ĐẾN 8 (THREADS BENCHMARK ROADMAP)

> **Dự án:** E-Community (BChat)  
> **Cơ sở lập kế hoạch:** Phân tích BA/PM so sánh với Threads (Meta) trên nền tảng hoàn thiện 100% Giai đoạn 1–4 (Commit `8a5791f`)  
> **Định vị sản phẩm:** *"Threads + Messenger/Discord Lite"* — Thảo luận công khai nhanh gọn kết hợp Chat đa phương tiện & WebRTC Call/Screen Share  
> **Cập nhật gần nhất:** 2026-12-17  

---

## 1. Bảng Theo Dõi Tiến Độ Tổng Thể (Progress Dashboard)

| Giai Đoạn | Mục Tiêu Trọng Tâm | Mức Ưu Tiên | Số Task | Tiến Độ | Trạng Thái |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **Giai đoạn 5** | Dọn nợ Core Social & UX Polish (CRUD Post, Like Comment, Điều hướng, Xóa Mock Data) | 🔴 P0 | 4 | `4 / 4` (100%) | 🟢 Hoàn thành |
| **Giai đoạn 6** | Bản sắc Threads — Vòng lặp Lan truyền & Khám phá (Repost/Quote, Bookmark, #Hashtag, @Mention, Hot Feed) | 🟠 P1 | 4 | `4 / 4` (100%) | 🟢 Hoàn thành |
| **Giai đoạn 7** | Đa phương tiện & Trải nghiệm Mobile-First (Video Post, Polls, Skeleton, Toast, Mobile Bottom Nav) | 🟡 P2 | 3 | `3 / 3` (100%) | 🟢 Hoàn thành |
| **Giai đoạn 8** | An toàn Cộng đồng & Khả năng Mở rộng (Block/Mute/Report, Reply Controls, Redis Socket Adapter) | 🔵 P3 | 3 | `3 / 3` (100%) | 🟢 Hoàn thành |
| **TỔNG** | **14 Tasks Nâng Cấp Lên Chuẩn Sản Phẩm Thương Mại** | — | **14** | **`14 / 14` (100%)** | 🟢 Hoàn thành 100% |

---

## 2. Chi Tiết Công Việc Theo Từng Giai Đoạn (Actionable Checklist)

---

### 🔴 GIAI ĐOẠN 5 (P0): HOÀN THIỆN CORE SOCIAL & DỌN NỢ UX

> **Mục tiêu:** Mọi thao tác cốt lõi người dùng mạng xã hội mong đợi đều hoạt động trọn vẹn, loại bỏ hoàn toàn dữ liệu giả (hardcoded) trên giao diện.

#### [x] Task 5.1 — Chỉnh sửa & Xóa bài viết (Edit & Delete Post) ✅
- **Ưu tiên:** P0 | **Effort:** Thấp | **Impact:** Rất cao
- **Backend:**
  - [x] Thêm validation `validateUpdatePostBody` trong `backend/middleware/postValidation.js`.
  - [x] Thêm `updatePost` & `deletePost` trong `backend/services/postService.js` (kiểm tra quyền tác giả `post.user === req.userId`, xóa cascade các `Comment` theo `postId` và `Notification` theo `post`).
  - [x] Thêm controller & routes `PATCH /api/posts/:id` và `DELETE /api/posts/:id` trong `backend/controllers/postController.js` & `backend/routes/postRoutes.js`.
- **Frontend:**
  - [x] Thêm menu `...` (chỉ hiện với chủ bài viết) trên header của `frontend/src/components/Post/Post.tsx`.
  - [x] Modal **Chỉnh sửa bài viết** (sửa nội dung kèm EmojiPicker, quyền riêng tư `public`/`followers`) + hộp thoại xác nhận **Xóa bài viết**.
  - [x] Cập nhật `useFeedStore` (`updatePostInFeed`, `removePostFromFeed`) để UI cập nhật tức thì không cần F5.
- **Tiêu chí nghiệm thu (AC):** Pass — đã có 3 test cases Jest/Supertest verify quyền `403`, cập nhật `200`, cascade delete `200`.

#### [x] Task 5.2 — Thả tim Bình luận (Like / Unlike Comment) ✅
- **Ưu tiên:** P0 | **Effort:** Thấp | **Impact:** Cao
- **Backend:**
  - [x] Thêm `likes: [{ type: ObjectId, ref: 'User' }]` vào `backend/models/Comment.js`.
  - [x] Thêm `toggleLikeComment` (dùng toán tử atomic `$addToSet` / `$pull`) trong `backend/services/commentService.js`.
  - [x] Thêm route `PUT /api/comments/:id/like` trong `backend/routes/commentRoutes.js` (kèm fix bug truyền `parentId` trong `commentController.js` & thêm enum `reply_comment` cho `Notification.js`).
- **Frontend:**
  - [x] Thêm nút tim + bộ đếm số lượt thích trên từng bình luận và bình luận con (`CommentThread`) trong `frontend/src/components/Post/Post.tsx` với optimistic UI & rollback khi lỗi.
- **Tiêu chí nghiệm thu (AC):** Pass — đã có test Jest/Supertest verify `$addToSet`.

#### [x] Task 5.3 — Điều hướng tự nhiên, Chia sẻ Link & Modal Followers/Following ✅
- **Ưu tiên:** P0 | **Effort:** Thấp | **Impact:** Rất cao
- **Frontend:**
  - [x] Click avatar hoặc tên tác giả trên `Post.tsx` → điều hướng sang `/:username`.
  - [x] Click ngày đăng / nội dung bài viết → mở trang chi tiết `/post/:postId`.
  - [x] Thêm nút **Chia sẻ (Copy Link)** trên thanh tương tác `Post.tsx` (sao chép `${origin}/post/${post._id}` vào clipboard + feedback *"Đã sao chép!"*).
  - [x] Trên `frontend/src/pages/ProfilePage/Profile.tsx`: bấm vào số `Followers` / `Following` → mở Modal hiển thị danh sách tài khoản kèm tab chuyển đổi, avatar, username và nút Follow/Unfollow nhanh.
- **Tiêu chí nghiệm thu (AC):** Pass — điều hướng chính xác, đóng modal bằng `ESC`/backdrop.

#### [x] Task 5.4 — Xóa sạch dữ liệu giả (Mock Data) trên HomePage ✅
- **Ưu tiên:** P0 | **Effort:** Thấp | **Impact:** Rất cao
- **Frontend:**
  - [x] Xóa khối `Skills` giả (`Hacker`, `Scammer`), `Communities` lặp 3 lần và `listStr` (Stories tĩnh) trong `frontend/src/pages/HomePage/Home.tsx`.
  - [x] Thay bằng khối **"Gợi ý theo dõi"** dữ liệu thật (có nút Theo dõi/Đang theo dõi đồng bộ `useAuthStore`) + **"Lối tắt nhanh"** + click Contacts mở thẳng Chat.
- **Tiêu chí nghiệm thu (AC):** Pass — không còn chữ/ảnh giả nào trên HomePage.

---

### 🟠 GIAI ĐOẠN 6 (P1): BẢN SẮC THREADS — LAN TRUYỀN & KHÁM PHÁ

> **Mục tiêu:** Bổ sung các vòng lặp tương tác lan truyền đặc trưng giúp người dùng tạo, chia sẻ lại và khám phá nội dung theo chủ đề.

#### [x] Task 6.1 — Repost (Đăng lại) & Quote Post (Trích dẫn bài viết) ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Rất cao
- **Backend:**
  - [x] Mở rộng `backend/models/Post.js`: thêm `postType` (`'original' | 'repost' | 'quote'`), `repostOf` (ObjectId `Post`, default `null`), `quoteText` (String), `repostCount` (Number, default `0`), `repostedBy` (`[ObjectId]`).
  - [x] API `POST /api/posts/:id/repost` (toggle Repost nhanh, chống repost trùng & unwrap repost lồng) + hỗ trợ `repostOf` & `quoteText` khi tạo Quote Post; đẩy thông báo `repost` cho tác giả gốc.
- **Frontend:**
  - [x] Thêm nút Repost (icon xoay vòng) trên `Post.tsx` với menu 2 lựa chọn: **Đăng lại ngay / Hủy đăng lại** và **Trích dẫn (Quote)** kèm modal trích dẫn.
  - [x] Hiển thị thẻ bài gốc được nhúng gọn đẹp bên trong bài Quote/Repost (bấm vào mở bài gốc) + xử lý trạng thái *"Bài viết gốc không còn tồn tại"*.
- **Tiêu chí nghiệm thu (AC):** Pass — đã verify chống repost trùng qua Jest/Supertest (`21/21` pass).

#### [x] Task 6.2 — Bookmark (Lưu bài viết) & Profile Tabs chuẩn Threads ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [x] Thêm `savedPosts: [{ type: ObjectId, ref: 'Post' }]` vào `backend/models/User.js` (tự dọn khi bài viết bị xóa).
  - [x] API `PUT /api/posts/:id/bookmark` (atomic `$addToSet`/`$pull`), `GET /api/posts/saved`, và `GET /api/users/:username/replies`.
- **Frontend:**
  - [x] Thêm icon Bookmark trên từng `Post.tsx` đồng bộ trực tiếp với `useAuthStore`.
  - [x] Nâng cấp `Profile.tsx` với 4 tab chuẩn Threads: **Bài viết | Trả lời | Ảnh/Media | Đã lưu** (tab *Đã lưu* chỉ hiện với chính chủ tài khoản).
- **Tiêu chí nghiệm thu (AC):** Pass — lưu/bỏ lưu tức thì với `$addToSet`/`$pull`, 4 tab Profile tải đúng dữ liệu.

#### [x] Task 6.3 — #Hashtag (Chủ đề) & @Mention Người dùng ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [x] Tạo `backend/utils/textParser.js` tự động trích xuất mảng `hashtags: [String]` (lowercase, hỗ trợ tiếng Việt Unicode, compound index) khi tạo/sửa `Post`.
  - [x] API `GET /api/posts/hashtag/:tag` (phân trang cursor) và `GET /api/posts/trending-tags` (Top 10 hashtag dùng nhiều trong 7 ngày, có fallback).
  - [x] Tự động phát hiện `@username` trong Post/Comment → tạo `Notification` (`type: 'mention'`) đẩy realtime qua Socket.IO (không tự notify chính mình).
- **Frontend:**
  - [x] Component `RichText` (`frontend/src/components/RichText/`) render thuần React (chống XSS) tự highlight `#tag` (mở trang `/hashtag/:tag`) & `@username` (mở `/:username`) bằng màu vàng `#eab308`.
  - [x] Trang `HashtagPage` (`/hashtag/:tag`, lazy-loaded) + widget **"Chủ đề nổi bật"** ở sidebar `Home.tsx`.
- **Tiêu chí nghiệm thu (AC):** Pass — verified Unicode hashtag/mention parsing, trending aggregation & cursor filter bằng Jest/Supertest.

#### [x] Task 6.4 — Thuật toán Xếp hạng "Khám phá" (Hot / Trending Feed) ✅
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [x] Thêm tùy chọn `sort=latest|trending` cho `GET /api/posts/feed?feed=all` (mặc định `latest`).
  - [x] Tính điểm Engagement `(likes*1 + comments*2 + reposts*3 + 1) / (ageInHours + 2)^1.5` qua MongoDB Aggregation Pipeline, ẩn bài `repost` thuần chống trùng lặp, phân trang Composite Cursor `<hotScore>_<_id>`.
- **Frontend:**
  - [x] Thêm bộ chuyển **Mới nhất / Nổi bật** ngay dưới thanh tab Khám phá trên `Home.tsx` + đồng bộ `useFeedStore`.
- **Tiêu chí nghiệm thu (AC):** Pass — verified Aggregation pipeline, lọc `postType !== 'repost'`, và cursor điểm số qua Jest/Supertest (`23/23` pass).

---

### 🟡 GIAI ĐOẠN 7 (P2): ĐA PHƯƠNG TIỆN & TRẢI NGHIỆM MOBILE-FIRST

> **Mục tiêu:** Nâng cấp cảm giác sử dụng mượt mà ngang tầm ứng dụng di động hiện đại.

#### [x] Task 7.1 — Đăng Video ngắn trong Bài viết (`Post`) ✅
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Mở rộng `Post.js` thêm `media: [{ url, type: 'image' | 'video' }]` (tương thích ngược 100% với `images: [String]`), thêm `POST /api/uploads/video` (`videoUpload` tối đa `25MB`, định dạng MP4/WebM/MOV/OGG lên Cloudinary `resource_type: 'video'`).
- **Frontend:** Chọn & xem trước video trong `CreatePostModal.tsx`, phát `<video controls playsInline preload="metadata">` ngay trên `Post.tsx` và hỗ trợ hiển thị badge Video trên tab Ảnh/Media của `Profile.tsx`.

#### [x] Task 7.2 — Bình chọn (Polls) trong Bài viết ✅
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Thêm sub-schema `poll: { options: [{ text, votes: [ObjectId] }], expiresAt }` trong `Post.js` + API `POST /api/posts/:id/vote` (atomic `$addToSet` với điều kiện `'poll.options.votes': { $ne: userId }`, kiểm tra hết hạn `expiresAt`).
- **Frontend:** Giao diện tạo 2–4 lựa chọn Poll + thời hạn (1/3/7 ngày) trong `CreatePostModal.tsx` + thẻ kết quả phần trăm mượt mà trên `Post.tsx`.

#### [x] Task 7.3 — Skeleton Loading, Hệ thống Toast & Mobile Bottom Navigation ✅
- **Ưu tiên:** P2 | **Effort:** Thấp | **Impact:** Cao
- **Frontend:**
  - [x] Tạo `ToastContainer` + `useToastStore` (thay sạch `alert()` trong `CreatePostModal.tsx` và `scripts/profile.ts`).
  - [x] Tạo `PostSkeleton` shimmer cards thay cho chữ *"Đang tải bài viết..."* trên `Home.tsx` và `HashtagPage.tsx`.
  - [x] Thêm `MobileBottomNav` (Home, Search, Create Post `+`, Chat với badge chưa đọc, Profile) cho màn hình di động (`max-width: 768px`), tự ẩn trong phòng chat 1-1 `/message/:id`.

---

### 🔵 GIAI ĐOẠN 8 (P3): AN TOÀN CỘNG ĐỒNG & KHẢ NĂNG MỞ RỘNG

> **Mục tiêu:** Bảo vệ người dùng chủ động và sẵn sàng chịu tải nhiều server.

#### [x] Task 8.1 — Block / Mute Người dùng & Report Bài viết ✅
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Thêm `blockedUsers`, `blockedBy`, `mutedUsers` trên `User.js`, model `Report.js` (compound unique index chống spam báo cáo trùng) + routes `/api/reports` & `/api/users/{block,unblock,mute,unmute,safety/lists}`; lọc tự động người bị chặn/tắt tiếng khỏi Feed, Hashtag, Search, Comment và chặn nhắn tin Chat (`403`).
- **Frontend:** Thêm tùy chọn **Tắt tiếng**, **Chặn**, **Báo cáo vi phạm** (`ReportModal`) trong menu `...` của `Post.tsx` và `Profile.tsx`; quản lý & gỡ chặn/mở tiếng trong `Setting.tsx`.

#### [x] Task 8.2 — Kiểm soát quyền trả lời (Reply Controls) ✅
- **Ưu tiên:** P3 | **Effort:** Thấp | **Impact:** Trung bình
- **Backend:** Thêm `replyPolicy: 'everyone' | 'followers' | 'nobody'` vào `Post.js`, kiểm tra quyền trong `commentService.addComment()` (`403` nếu không đủ quyền; chủ bài luôn bình luận được).
- **Frontend:** Chọn quyền bình luận khi tạo (`CreatePostModal.tsx`) và sửa bài viết (`Post.tsx`), hiển thị badge và thông báo rõ nếu bài viết giới hạn bình luận.

#### [x] Task 8.3 — Redis Adapter cho Socket.IO (`@socket.io/redis-adapter`) ✅
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Cao (khi scale)
- **Backend:** Cài `@socket.io/redis-adapter` + `redis`, tạo `backend/config/redisAdapter.js`, tích hợp vào `realtimeService.js` và Graceful Shutdown (`SIGTERM`/`SIGINT`) trong `server.js`. Tự động kích hoạt Redis Pub/Sub nếu có `REDIS_URL`, tự fallback an toàn về In-Memory khi chạy 1 server Render Free hoặc mất kết nối Redis. Verified 3 kịch bản bằng Jest (`38/38` tests pass).

---

## 3. Tiêu Chuẩn Hoàn Thành Mỗi Task (Definition of Done — DoD)

Theo đúng [RULES.md](file:///d:/Project/E-Community/RULES.md), mỗi task chỉ được đánh dấu `[x]` khi đạt đủ 5 điều kiện:
1. **Backend:** `node -c` không lỗi + bổ sung test vào `backend/tests/` và `npm --prefix backend test` pass 100%.
2. **Frontend:** `npm --prefix frontend run build` (`tsc && vite build`) pass 0 lỗi.
3. **UI/UX:** Khớp Dark & Gold theme BChat (`#1A1A1A` / `#282828` / `#eab308`), hiển thị tốt trên cả Desktop & Mobile.
4. **Docs:** Cập nhật checkbox trong file này (`docs/ROADMAP-PHASE-5-TO-8.md`), tài liệu mô-đun tương ứng và `docs/SUMMARY.md`.
5. **CI/CD:** Push lên GitHub và pipeline `.github/workflows/ci.yml` báo xanh ✅.
