# BÁO CÁO KỸ THUẬT & KIỂM THỬ QA — GIAI ĐOẠN 5 (CORE SOCIAL & UX POLISH)

> **Dự án:** E-Community (BChat)  
> **Vai trò thực hiện:** Senior Fullstack Developer & Senior QA Tester  
> **Ngày hoàn thành:** 2026-12-17  
> **Kết quả tổng thể:** 🟢 **4/4 Tasks Hoàn Thành 100% — 0 Regression — 16/16 Jest Tests Pass**

---

## 1. Bảng Kết Quả Kiểm Thử & Hiệu Năng (Regression & Performance Matrix)

| Tiêu chí kiểm tra | Kết quả | Chi tiết đo đạc |
| :--- | :---: | :--- |
| **Backend Syntax (`node -c` toàn bộ `backend/`)** | ✅ Pass | 0 lỗi cú pháp |
| **Unit & Integration Tests (`npm --prefix backend test`)** | ✅ Pass | **3/3 Test Suites — 16/16 Test Cases Pass** (6.30s) |
| **Frontend Production Build (`tsc && vite build`)** | ✅ Pass | 225 modules built trong **3.29s**, 0 lỗi TypeScript / SCSS |
| **Main Bundle Size Impact (Code Splitting)** | ✅ Không phình | `index.js`: `319.80 kB` (gzip `104.68 kB`) — giữ nguyên như sau Task 4.1 (`+0.17 kB` không đáng kể) |
| **Live Server Health Check (`GET /health`)** | ✅ Pass | `OK \| HTTP 200` (Nodemon tự reload ổn định) |

---

## 2. Chi Tiết Kỹ Thuật & Kiểm Thử Từng Task

### Task 5.4 — Xóa Sạch Mock Data Trên HomePage & Widget "Gợi ý theo dõi"
* **Cách triển khai & Kỹ thuật:**
  - Loại bỏ hoàn toàn khối giả `Skills` (`Hacker`, `Scammer`), `Communities` lặp 3 lần và `listStr` (Stories tĩnh) trong `frontend/src/pages/HomePage/Home.tsx` & `home.scss`.
  - Xây dựng widget **"Gợi ý theo dõi"** bằng `useMemo` tính tập `followingIdSet` ($O(1)$ lookup) để lọc những người chưa theo dõi từ danh sách user thật, kèm nút **Theo dõi / Đang theo dõi** gọi API atomic `POST /api/users/follow/:id` & `/unfollow/:id` (chống double-click bằng `followBusyIds` map) và đồng bộ trực tiếp `useAuthStore.setUser()` (cập nhật luôn bộ đếm `Following` ở card cá nhân phía trên).
  - Thêm widget **"Lối tắt nhanh"** (Chỉnh sửa hồ sơ, Tin nhắn & Cuộc gọi, Cài đặt & Bảo mật) và gắn `onClick` vào cột **Contacts** để bấm tên bạn bè mở thẳng `/message/:friendId`.
* **QA Checkpoint:** Phát hiện `AuthState` chưa có action `setUser` → bổ sung sạch vào `frontend/src/stores/authStore.ts`, `tsc --noEmit` Pass 100%.

---

### Task 5.1 — Chỉnh Sửa & Xóa Bài Viết (Edit & Delete Post)
* **Cách triển khai & Kỹ thuật:**
  - **Backend (`postValidation.js`, `postService.js`, `postController.js`, `postRoutes.js`):**
    - `PATCH /api/posts/:id`: kiểm tra `authMiddleware` + `validatePostIdParam` + `validateUpdatePostBody`, xác minh quyền sở hữu (`post.user.toString() === userId.toString()` → trả `403 Forbidden` nếu không phải tác giả), chặn xóa rỗng nội dung nếu bài không có ảnh.
    - `DELETE /api/posts/:id`: xác minh quyền sở hữu → chạy song song `Promise.all([Comment.deleteMany({ postId }), Notification.deleteMany({ post: postId }), Post.deleteOne({ _id: postId })])` để xóa sạch dữ liệu liên quan (Cascade Delete) trong 1 vòng I/O song song.
  - **Frontend (`feedStore.ts`, `Post.tsx`, `Post.scss`):**
    - Thêm `updatePostInFeed()` và `removePostFromFeed()` vào `useFeedStore` để cập nhật/xóa bài tức thì không cần F5.
    - Thêm menu `...` (tự đóng khi click ra ngoài qua `mousedown` listener) chỉ hiện với chủ bài viết, kèm **Modal Chỉnh sửa** (tích hợp sẵn `EmojiPickerButton` + chọn quyền riêng tư) và **Modal Xác nhận Xóa** chuẩn Dark & Gold BChat (không dùng `window.confirm`).
* **QA Checkpoint:** Thêm 3 test cases Jest + Supertest trong `backend/tests/post-feed.test.js` (403 non-owner edit, 200 owner edit, 200 cascade delete).

---

### Task 5.2 — Thả Tim Bình Luận (Like / Unlike Comment)
* **Cách triển khai & Kỹ thuật:**
  - **Backend (`Comment.js`, `commentService.js`, `commentController.js`, `commentRoutes.js`):**
    - Thêm `likes: [{ type: ObjectId, ref: 'User' }]` vào `Comment` schema.
    - `PUT /api/comments/:id/like`: dùng toán tử nguyên tử MongoDB **`$addToSet` / `$pull`** (chống Race Condition / duplicate ID khi bấm đúp nhanh).
  - **Frontend (`types/comment.tsx`, `Post.tsx`, `Post.scss`):**
    - Hỗ trợ thả tim đệ quy trên toàn bộ cây bình luận (cả bình luận gốc lẫn Nested Replies) bằng **Optimistic UI** (đổi màu tim & số đếm ngay lập tức trong 0ms, tự đồng bộ với response server và tự rollback nếu mạng lỗi).
* **QA Checkpoint:** Thêm test case Jest/Supertest verify `$addToSet` trên `PUT /api/comments/:id/like`.

---

### Task 5.3 — Điều Hướng Tự Nhiên, Chia Sẻ Link & Modal Followers/Following
* **Cách triển khai & Kỹ thuật:**
  - **`Post.tsx` & `Post.scss`:**
    - Click avatar / tên / `@username` tác giả → điều hướng `/:username`.
    - Click ngày đăng hoặc nội dung bài → điều hướng `/post/:postId` (tự kiểm tra `location.pathname` để không push history trùng khi đang ở trang chi tiết).
    - Nút **Chia sẻ (Copy Link)** dùng `navigator.clipboard.writeText()` (có fallback `textarea` + `execCommand('copy')`) kèm hiệu ứng xanh `"Đã sao chép!"` trong 2.2s.
  - **`Profile.tsx` & `profile.scss`:**
    - Click số `followers` / `following` mở **Followers / Following Modal** có 2 tab chuyển đổi mượt mà, bấm vào từng user mở trang cá nhân và tự đóng modal, có nút **Theo dõi / Đang theo dõi** nhanh, hỗ trợ đóng bằng phím `ESC` và click backdrop.
    - Click ảnh trong lưới `Ảnh` bên cột trái Profile → mở thẳng chi tiết bài viết `/post/:postId`.

---

## 3. Ba Lỗi Ẩn Có Sẵn Đã Phát Hiện & Sửa Triệt Để Trong Quá Trình QA

Đây là giá trị lớn nhất của quy trình kiểm tra chéo Senior Dev + QA:
1. **Lỗi truyền thiếu `parentId` ở `backend/controllers/commentController.js`:** Middleware `commentValidation.js` đã validate `req.validated.parentId`, nhưng `commentController.addComment` trước đó quên truyền `parentId` xuống `commentService.addComment` → **Đã sửa**, Nested Replies hoạt động chuẩn xác end-to-end.
2. **Lỗi thiếu enum `'reply_comment'` trong `backend/models/Notification.js`:** `commentService.js` gọi `createNotification({ type: 'reply_comment' })` nhưng Schema `Notification` và `Header.tsx` chưa khai báo `'reply_comment'` → **Đã bổ sung đầy đủ** ở cả Backend Model & Frontend Header.
3. **Lỗi tên trường Cascade Delete Comment (`post` vs `postId`):** Schema `Comment.js` đặt khóa ngoại là `postId` → đã chuẩn hóa `Comment.deleteMany({ postId })` trong `postService.deletePost()` và kiểm chứng trực tiếp bằng Jest spy.
