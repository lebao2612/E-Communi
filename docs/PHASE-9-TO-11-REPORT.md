# BÁO CÁO KỸ THUẬT & KIỂM THỬ GIAI ĐOẠN 9–11 (MỨC 1 & MỨC 2)

> **Dự án**: E-Community (BChat)  
> **Ngày hoàn thành**: 2026-12-19  
> **Phạm vi**: Toàn bộ Mức 1 (Giai đoạn 9) & Mức 2 (Giai đoạn 10–11) — 6 Tasks lớn  
> **Trạng thái QA**: ✅ **100% PASS** (`5/5` Jest Suites, `52/52` Tests, `tsc && vite build` 0 lỗi)

---

## 1. Tổng Kết Kiểm Thử Tự Động & Build

| Hạng mục kiểm thử | Lệnh thực thi | Kết quả |
| :--- | :--- | :--- |
| Backend Syntax Check | `node -c` trên toàn bộ file chỉnh sửa/tạo mới | ✅ 0 lỗi |
| Backend Integration & Unit Tests | `npm --prefix backend test` | ✅ **5/5 suites — 52/52 tests passed** |
| Frontend TypeScript + Vite Build | `npm --prefix frontend run build` | ✅ **0 lỗi**, build `3.84s`, giảm **4.78 MB** asset rác |

---

## 2. Chi Tiết Kỹ Thuật Từng Giai Đoạn

### Giai đoạn 9 (Mức 1 — Polish, Bảo mật & Tối ưu)
1. **Task 9.1 — Nâng cấp Tìm kiếm toàn cục (Hybrid Search + Hashtag Tab + Lịch sử):**
   - **Backend** (`searchService.js`, `searchValidation.js`): Chuyển từ `$text` thuần sang tìm kiếm lai `$regex` không phân biệt hoa/thường theo tiền tố/chuỗi con (hỗ trợ tìm nửa từ như `leb`, `#tag`, `@user`), loại bỏ tài khoản bị chặn & bị khóa (`isSuspended`), bổ sung MongoDB Aggregation cho tab `hashtags`.
   - **Frontend** (`searchStore.ts`, `Search.tsx`, `Search.scss`): Chuyển sang `api` có JWT Authorization header, lưu lịch sử tìm kiếm vào `localStorage`, sửa nút `Xem trang`, thêm 3 tab `Người dùng | Bài viết | Chủ đề`, dùng `PostSkeleton`, Việt hóa 100%.
2. **Task 9.2 — Bảo mật, Dọn asset 4.78 MB, ErrorBoundary & Cài đặt tương tác:**
   - **Bảo mật API**: Gắn `authMiddleware` + phân trang (`limit <= 100`) + lọc block/suspend cho `GET /api/users/` chống scrape dữ liệu.
   - **Default Cover Gradient**: Đổi `User.coverImage` mặc định sang `""` và tạo helper `hasCustomCoverImage` hiển thị gradient Dark & Gold khi chưa đặt ảnh bìa.
   - **Tối ưu Bundle**: Gỡ import ảnh rác `aotuong.jpg` (**4.78 MB**) khỏi `frontend/src/assets/images/index.tsx`.
   - **ErrorBoundary & Dynamic Title**: Bọc toàn ứng dụng bằng `ErrorBoundary.tsx` chống trắng màn hình khi crash; tự cập nhật `document.title` dạng `(N) BChat - E-Community`.
   - **Cài đặt âm thanh & Việt hóa**: Thêm công tắc bật/tắt âm thanh thông báo lưu `localStorage` (`bchat_sound_enabled`) trong `Setting.tsx` kết nối trực tiếp `notificationSound.ts`; dọn icon trang trí không dùng ở `Message.tsx`.

### Giai đoạn 10 (Mức 2 — Chat Pro & Tin nhắn thoại)
3. **Task 10.1 — Đã xem realtime, Reaction, Reply & Thu hồi tin nhắn:**
   - **Database & API** (`Message.js`, `messageValidation.js`, `messageService.js`, `messageController.js`, `messageRoutes.js`):
     - Bổ sung `replyTo`, `reactions: [{ userId, emoji }]`, `isDeleted`.
     - Thêm `PUT /api/messages/:id/react` (toggle/đổi cảm xúc), `DELETE /api/messages/:id` (chỉ chủ tin nhắn được thu hồi).
     - Đồng bộ thời gian thực qua Socket.IO (`conversation_read`, `message_reaction_updated`, `message_unsent`).
   - **Frontend** (`messageStore.ts`, `realtimeStore.ts`, `scripts/message.ts`, `Message.tsx`, `message.scss`): Hiển thị `"Đã gửi"` / `"Đã xem"` realtime dưới tin cuối, thanh hover hành động (6 emoji nhanh, Trả lời, Thu hồi), thanh xem trước reply phía trên ô nhập.
4. **Task 10.2 — Tin nhắn thoại (Voice Message):**
   - **Backend** (`uploadMiddleware.js`, `uploadValidation.js`, `uploadService.js`, `uploadController.js`, `uploadRoutes.js`): Thêm `POST /api/uploads/audio` (≤10MB, chuẩn hóa MIME codec `audio/webm;codecs=opus`, lưu Cloudinary `resource_type: 'video'`).
   - **Frontend**: Ghi âm trực tiếp bằng `MediaRecorder` API, thanh ghi âm đếm giây + Hủy / Gửi thoại, trình phát `<audio controls>` ngay trong bong bóng chat.

### Giai đoạn 11 (Mức 2 — Profile Pro & Admin Moderation Dashboard)
5. **Task 11.1 — Ghim bài viết, Liên kết MXH, Tích xanh & Gợi ý bạn chung:**
   - **Schema & API** (`User.js`, `userValidation.js`, `userService.js`, `userController.js`, `userRoutes.js`, `postService.js`):
     - Thêm `role`, `isVerifiedBadge`, `isSuspended`, `pinnedPost`, sanitize `socialLinks` (tối đa 5 link, chỉ nhận `http://` hoặc `https://` chống XSS).
     - `PUT /api/users/pin-post/:postId`: kiểm tra chủ bài viết và bật/tắt ghim.
     - `GET /api/users/suggestions`: tính đồ thị **bạn chung (`mutualCount`)** từ danh sách `following`, xếp hạng ưu tiên bạn chung cao nhất.
   - **Frontend**: `VerifiedBadge.tsx` hiển thị toàn hệ thống; Ghim/Bỏ ghim trong menu `...` của `Post.tsx` & banner `"Bài viết đã ghim"` trên `Profile.tsx`; trình nhập/hiển thị `socialLinks` ở `Changeprofile.tsx` & `Profile.tsx`; widget "Gợi ý theo dõi" ở `Home.tsx` hiển thị `"Có X người theo dõi chung"`.
6. **Task 11.2 — Admin Moderation Dashboard (`/admin` — RBAC):**
   - **Backend** (`adminAuth.js`, `adminService.js`, `adminController.js`, `adminRoutes.js`, `app.js`, `authService.js`):
     - Phân quyền RBAC chặt (`role === 'admin'`), khóa đăng nhập/refresh token ngay lập tức cho tài khoản `isSuspended`.
     - Bộ 6 API quản trị: `/api/admin/stats` (KPI + biểu đồ 7 ngày), `/api/admin/reports`, `PATCH /api/admin/reports/:id` (xóa bài cascade / khóa user / bỏ qua), `/api/admin/users`, `/api/admin/users/:id/verify` (tích xanh), `/api/admin/users/:id/suspend` (chặn tự khóa & chặn khóa admin khác).
   - **Frontend** (`Admin.tsx`, `Admin.scss`, `App.tsx`, `Setting.tsx`): Trang `/admin` lazy-load tách chunk riêng (`3.05 kB` gzip) với 3 tab Tổng quan (biểu đồ 7 ngày), Báo cáo vi phạm, Quản lý người dùng & Tích xanh; lối tắt chỉ hiện với tài khoản `role: 'admin'`.
