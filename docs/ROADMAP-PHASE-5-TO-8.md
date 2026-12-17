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
| **Giai đoạn 6** | Bản sắc Threads — Vòng lặp Lan truyền & Khám phá (Repost/Quote, Bookmark, #Hashtag, @Mention, Hot Feed) | 🟠 P1 | 4 | `0 / 4` (0%) | ⬜ Chưa bắt đầu |
| **Giai đoạn 7** | Đa phương tiện & Trải nghiệm Mobile-First (Video Post, Polls, Skeleton, Toast, Mobile Bottom Nav) | 🟡 P2 | 3 | `0 / 3` (0%) | ⬜ Chưa bắt đầu |
| **Giai đoạn 8** | An toàn Cộng đồng & Khả năng Mở rộng (Block/Mute/Report, Reply Controls, Redis Socket Adapter) | 🔵 P3 | 3 | `0 / 3` (0%) | ⬜ Chưa bắt đầu |
| **TỔNG** | **14 Tasks Nâng Cấp Lên Chuẩn Sản Phẩm Thương Mại** | — | **14** | **`4 / 14` (29%)** | 🟡 Đang triển khai |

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

#### [ ] Task 6.1 — Repost (Đăng lại) & Quote Post (Trích dẫn bài viết)
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Rất cao
- **Backend:**
  - [ ] Mở rộng `backend/models/Post.js`: thêm `repostOf` (ObjectId `Post`, default `null`), `quoteText` (String), `repostCount` (Number, default `0`).
  - [ ] API `POST /api/posts/:id/repost` (toggle Repost nhanh) & hỗ trợ `repostOf` khi tạo Quote Post; đẩy thông báo `repost` cho tác giả gốc.
- **Frontend:**
  - [ ] Thêm nút Repost (icon xoay vòng) trên `Post.tsx` với menu 2 lựa chọn: **Đăng lại ngay (Repost)** và **Trích dẫn (Quote)**.
  - [ ] Hiển thị thẻ bài gốc được nhúng gọn đẹp bên trong bài Quote/Repost (bấm vào mở bài gốc).
- **Tiêu chí nghiệm thu (AC):** Không cho phép 1 user Repost trùng 1 bài nhiều lần; xóa bài gốc hiển thị trạng thái *"Bài viết gốc không còn tồn tại"*.

#### [ ] Task 6.2 — Bookmark (Lưu bài viết) & Profile Tabs chuẩn Threads
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [ ] Thêm `savedPosts: [{ type: ObjectId, ref: 'Post' }]` vào `User.js` (hoặc collection `Bookmark`).
  - [ ] API `PUT /api/posts/:id/bookmark` (atomic `$addToSet`/`$pull`), `GET /api/posts/saved`, và `GET /api/users/:username/replies` (lấy các bình luận của user).
- **Frontend:**
  - [ ] Thêm icon Bookmark trên từng `Post.tsx`.
  - [ ] Nâng cấp `Profile.tsx` với 4 tab chuẩn Threads: **Bài viết | Trả lời | Ảnh/Media | Đã lưu** (tab *Đã lưu* chỉ hiện với chính chủ tài khoản).
- **Tiêu chí nghiệm thu (AC):** Lưu/bỏ lưu tức thì; các tab trên Profile tải đúng dữ liệu tương ứng.

#### [ ] Task 6.3 — #Hashtag (Chủ đề) & @Mention Người dùng
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [ ] Tự động trích xuất mảng `hashtags: [String]` (lowercase, index) khi tạo/sửa `Post`.
  - [ ] API `GET /api/posts/hashtag/:tag` (phân trang cursor) và `GET /api/posts/trending-tags` (Top 10 hashtag dùng nhiều trong 7 ngày).
  - [ ] Tự động phát hiện `@username` trong Post/Comment → tạo `Notification` (`type: 'mention'`) đẩy realtime qua Socket.IO.
- **Frontend:**
  - [ ] Component `RichText` tự động parse và highlight `#tag` (click lọc bài theo chủ đề) & `@username` (click mở trang cá nhân) bằng màu vàng `#eab308`.
  - [ ] Hiển thị widget **"Chủ đề nổi bật"** ở sidebar HomePage.
- **Tiêu chí nghiệm thu (AC):** Không XSS khi render text; `@mention` gửi đúng thông báo (không tự notify chính mình).

#### [ ] Task 6.4 — Thuật toán Xếp hạng "Khám phá" (Hot / Trending Feed)
- **Ưu tiên:** P1 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:**
  - [ ] Thêm tùy chọn `sort=latest|trending` cho `GET /api/posts/feed?feed=all`.
  - [ ] Tính điểm Engagement (`likes*1 + comments*2 + reposts*3`) kết hợp suy giảm theo thời gian (time-decay) qua MongoDB Aggregation Pipeline.
- **Frontend:**
  - [ ] Thêm nút chuyển nhỏ **Mới nhất / Nổi bật** ngay cạnh tab Khám phá trên `Home.tsx`.
- **Tiêu chí nghiệm thu (AC):** Bài viết nhiều tương tác gần đây được ưu tiên đẩy lên đầu ở chế độ *Nổi bật*.

---

### 🟡 GIAI ĐOẠN 7 (P2): ĐA PHƯƠNG TIỆN & TRẢI NGHIỆM MOBILE-FIRST

> **Mục tiêu:** Nâng cấp cảm giác sử dụng mượt mà ngang tầm ứng dụng di động hiện đại.

#### [ ] Task 7.1 — Đăng Video ngắn trong Bài viết (`Post`)
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Mở rộng `Post.js` thêm `media: [{ url, type: 'image' | 'video' }]` (tương thích ngược với `images: [String]`), tái sử dụng pipeline upload video `25MB` lên Cloudinary (`resource_type: 'video'`).
- **Frontend:** Cho phép chọn video trong `CreatePostModal.tsx` và phát `<video controls playsInline preload="metadata">` ngay trên `Post.tsx`.

#### [ ] Task 7.2 — Bình chọn (Polls) trong Bài viết
- **Ưu tiên:** P2 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Thêm sub-schema `poll: { options: [{ text, votes: [ObjectId] }], expiresAt }` trong `Post.js` + API `POST /api/posts/:id/vote` (atomic, mỗi user chỉ bầu 1 lựa chọn).
- **Frontend:** Giao diện thêm 2–4 lựa chọn Poll trong `CreatePostModal` + thanh phần trăm kết quả mượt mà sau khi bình chọn trên `Post.tsx`.

#### [ ] Task 7.3 — Skeleton Loading, Hệ thống Toast & Mobile Bottom Navigation
- **Ưu tiên:** P2 | **Effort:** Thấp | **Impact:** Cao
- **Frontend:**
  - [ ] Tạo `ToastContainer` + `useToastStore` (thay toàn bộ `alert()` trong `CreatePostModal.tsx` và các trang khác).
  - [ ] Tạo `PostSkeleton` shimmer cards thay cho chữ *"Đang tải bài viết..."*.
  - [ ] Thêm thanh điều hướng đáy màn hình (Bottom Tab Bar: Home, Search, Create Post, Chat, Profile) cho màn hình di động (`max-width: 768px`).

---

### 🔵 GIAI ĐOẠN 8 (P3): AN TOÀN CỘNG ĐỒNG & KHẢ NĂNG MỞ RỘNG

> **Mục tiêu:** Bảo vệ người dùng chủ động và sẵn sàng chịu tải nhiều server.

#### [ ] Task 8.1 — Block / Mute Người dùng & Report Bài viết
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Cao
- **Backend:** Thêm `blockedUsers: [ObjectId]`, `mutedUsers: [ObjectId]` trên `User.js`, model `Report.js` (`reporter`, `targetType`, `targetId`, `reason`, `status`), lọc tự động người bị chặn/tắt tiếng khỏi Feed, Search và Chat.
- **Frontend:** Thêm tùy chọn **Chặn**, **Tắt tiếng**, **Báo cáo vi phạm** trong menu `...` của Post và Profile; quản lý danh sách đã chặn trong `Setting.tsx`.

#### [ ] Task 8.2 — Kiểm soát quyền trả lời (Reply Controls)
- **Ưu tiên:** P3 | **Effort:** Thấp | **Impact:** Trung bình
- **Backend:** Thêm `replyPolicy: 'everyone' | 'followers' | 'nobody'` vào `Post.js`, kiểm tra quyền trong `commentService.addComment()`.
- **Frontend:** Chọn quyền bình luận khi đăng bài và hiển thị thông báo rõ nếu bài viết giới hạn người bình luận.

#### [ ] Task 8.3 — Redis Adapter cho Socket.IO (`@socket.io/redis-adapter`)
- **Ưu tiên:** P3 | **Effort:** Trung bình | **Impact:** Cao (khi scale)
- **Backend:** Tích hợp `@socket.io/redis-adapter` (kích hoạt tự động nếu có biến môi trường `REDIS_URL`, fallback in-memory nếu chạy 1 instance Render Free).

---

## 3. Tiêu Chuẩn Hoàn Thành Mỗi Task (Definition of Done — DoD)

Theo đúng [RULES.md](file:///d:/Project/E-Community/RULES.md), mỗi task chỉ được đánh dấu `[x]` khi đạt đủ 5 điều kiện:
1. **Backend:** `node -c` không lỗi + bổ sung test vào `backend/tests/` và `npm --prefix backend test` pass 100%.
2. **Frontend:** `npm --prefix frontend run build` (`tsc && vite build`) pass 0 lỗi.
3. **UI/UX:** Khớp Dark & Gold theme BChat (`#1A1A1A` / `#282828` / `#eab308`), hiển thị tốt trên cả Desktop & Mobile.
4. **Docs:** Cập nhật checkbox trong file này (`docs/ROADMAP-PHASE-5-TO-8.md`), tài liệu mô-đun tương ứng và `docs/SUMMARY.md`.
5. **CI/CD:** Push lên GitHub và pipeline `.github/workflows/ci.yml` báo xanh ✅.
