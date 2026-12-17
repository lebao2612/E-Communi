# BÁO CÁO TRIỂN KHAI & KIỂM THỬ QA — NHÓM 3 (CHAT REALTIME & WEBRTC CALL)

> **Dự án:** E-Community (BChat)  
> **Vai trò thực hiện:** Fullstack Developer + QA Tester + UI/UX Designer + PM  
> **Ngày hoàn thành:** 2026-12-17  
> **Trạng thái tổng thể Nhóm 3:** 🟢 **4/4 Tasks Hoàn Thành 100% — Build & Health Check Pass**

---

## 1. Tóm Tắt Tiến Độ & Kết Quả Kiểm Thử Tổng Thể

| Task | Tên Tính Năng | Backend | Frontend | Logic / Edge Cases | UI / UX | Trạng Thái |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **3.1** | Gửi ảnh & file đính kèm trong Chat (+ Emoji Picker) | ✅ Pass | ✅ Pass | ✅ Pass | ✅ Pass | 🟢 Done |
| **3.2** | Hiệu ứng "Đang nhập tin nhắn..." (Typing Indicator) | ✅ Pass | ✅ Pass | ✅ Pass | ✅ Pass | 🟢 Done |
| **3.3** | Call Timeout 40s + Thông báo "Cuộc gọi nhỡ" | ✅ Pass | ✅ Pass | ✅ Pass | ✅ Pass | 🟢 Done |
| **3.4** | Chia sẻ màn hình (Screen Sharing WebRTC) | ✅ Pass | ✅ Pass | ✅ Pass | ✅ Pass | 🟢 Done |

### Kết Quả Verify Hệ Thống
- **Backend JS Syntax Check (`node -c` toàn bộ `backend/`):** 0 lỗi ✅
- **Frontend Production Build (`tsc && vite build`):** 0 lỗi TypeScript, 0 lỗi SCSS, 225 modules built thành công ✅
- **Live Server Health Check (`GET http://localhost:5000/health`):** `OK | HTTP 200` (Nodemon tự reload không crash) ✅

---

## 2. Báo Cáo Chi Tiết Từng Task (Dev + Tester + Designer + PM)

### Task 3.1: Gửi Ảnh & File Đính Kèm Trong Chat 1-1 (+ Emoji Picker)

* **Kiến trúc & File thay đổi:**
  - Backend: `backend/models/Message.js`, `backend/middleware/uploadMiddleware.js`, `backend/middleware/uploadValidation.js`, `backend/services/uploadService.js`, `backend/controllers/uploadController.js`, `backend/routes/uploadRoutes.js`, `backend/middleware/messageValidation.js`, `backend/controllers/messageController.js`, `backend/services/messageService.js`.
  - Frontend: `frontend/src/types/message.tsx`, `frontend/src/scripts/message.ts`, `frontend/src/pages/MessagePage/Message.tsx`, `frontend/src/pages/MessagePage/message.scss`.
* **Kiểm tra Bảo mật & Logic (QA Audit):**
  - Giới hạn **tối đa 5 tệp / tin nhắn**, **≤ 10MB / tệp**, kiểm tra whitelist MIME type (ảnh + PDF/Word/Excel/PPT/TXT/ZIP).
  - Ảnh tải lên chat bắt buộc đi qua kiểm tra chữ ký nhị phân (`hasValidImageSignature`) + **Sightengine AI Content Moderation** giống như bài viết.
  - Sanitize toàn bộ metadata `attachments` tại `messageValidation.js`.
  - Quản lý bộ nhớ trình duyệt: Gọi `URL.revokeObjectURL()` khi xóa hoặc gửi xong tệp đính kèm, chống memory leak.
* **Kiểm tra UI/UX (Designer Audit):**
  - Khay xem trước tệp (`pendingAttachmentsBar`) có ảnh thumbnail / chip tên file + nút `×` xóa nhanh trước khi gửi.
  - Bong bóng chat hỗ trợ gửi kèm chữ + ảnh/file hoặc chỉ ảnh/file; bấm ảnh mở Lightbox phóng to; tệp tài liệu hiển thị tên file, dung lượng (`KB`/`MB`) và nút tải xuống.
  - Tích hợp luôn `EmojiPickerButton` (từ Task 2.3) vào thanh chat.

---

### Task 3.2: Hiệu Ứng "Đang Nhập Tin Nhắn..." (Typing Indicator)

* **Kiến trúc & File thay đổi:**
  - Backend: `backend/services/realtimeService.js` (`typing`, `stop_typing`, `user_typing`, `user_stop_typing`).
  - Frontend: `frontend/src/stores/messageStore.ts`, `frontend/src/scripts/message.ts`, `frontend/src/pages/MessagePage/Message.tsx`, `frontend/src/pages/MessagePage/message.scss`.
* **Kiểm tra Hiệu năng & Edge Cases (QA Audit):**
  - **Chống spam Socket:** Throttle sự kiện `typing` tối đa 1 lần mỗi **1.5 giây**, tự động gửi `stop_typing` sau **2.5 giây** ngừng gõ.
  - **Chống kẹt trạng thái (Stuck Typing):**
    1. Tự tắt ngay khi nhận được tin nhắn mới từ đối phương (`receiveMessage`).
    2. Tự tắt khi người gõ chuyển sang cuộc hội thoại khác hoặc gửi tin nhắn xong.
    3. Server theo dõi `socket.typingTargets` → tự phát `user_stop_typing` nếu người gõ đột ngột mất mạng/đóng tab (`disconnect`).
    4. Client có bộ đếm dự phòng **5 giây** tự tắt nếu gói tin `stop_typing` bị rớt mạng.
* **Kiểm tra UI/UX (Designer Audit):**
  - Bong bóng 3 chấm vàng `#eab308` nhấp nhô mượt mà (`typingDotBounce`) ở cuối khung chat + dòng trạng thái *"Đang nhập tin nhắn..."* nổi bật trên header hội thoại.

---

### Task 3.3: Call Timeout 40s + Thông Báo "Cuộc Gọi Nhỡ" (Missed Call)

* **Kiến trúc & File thay đổi:**
  - Backend: `backend/models/Notification.js` (thêm enum `'missed_call'`), `backend/services/realtimeService.js` (`pendingCalls` Map + timer 40s + tạo `Notification` & `Message` hệ thống).
  - Frontend: `frontend/src/types/notification.ts`, `frontend/src/components/Header/Header.tsx`, `frontend/src/stores/webrtcStore.ts`, `frontend/src/hooks/useWebRTC.ts`, `frontend/src/pages/MessagePage/Message.tsx`, `frontend/src/pages/MessagePage/message.scss`.
* **Kiểm tra Logic & Edge Cases (QA Audit):**
  - **Đồng bộ 2 tầng:** Server giữ timer chính **40 giây** (`CALL_TIMEOUT_MS = 40000`), Client giữ fallback timer 41.5 giây.
  - Hủy timer sạch sẽ ngay khi có `accept_call`, `reject_call`, `end_call`, hoặc người gọi ngắt kết nối (`disconnect`).
  - **Fix bug cũ phát hiện khi QA:** Trước đây `socket.on('call_accepted')` trong `useWebRTC.ts` không được dọn khi cuộc gọi bị từ chối/hủy → đã chuyển sang `socket.once` + `socket.off('call_accepted')` trong `endCallLocally()`.
  - **Fix bug phát hiện khi QA `realtimeStore.ts` & `messageStore.ts`:** Thêm deduplication theo `_id` trong `appendMessage()` và không tăng badge chưa đọc / không phát chuông khi tin nhắn hệ thống có `user1 === currentUserId`.
  - Khi hết 40s: Tự tạo bản ghi `Notification` (`missed_call`) đẩy realtime lên chuông Header (bấm vào nhảy thẳng sang `/message/:senderId`) + lưu tin nhắn hệ thống (`📞 Cuộc gọi thoại nhỡ` / `📹 Cuộc gọi video nhỡ`) vào khung chat.

---

### Task 3.4: Chia Sẻ Màn Hình Trong Cuộc Gọi Video WebRTC (Screen Sharing)

* **Kiến trúc & File thay đổi:**
  - Backend: `backend/services/realtimeService.js` (`screen_share_started` / `screen_share_stopped` → `partner_screen_share_started` / `partner_screen_share_stopped`).
  - Frontend: `frontend/src/stores/webrtcStore.ts`, `frontend/src/hooks/useWebRTC.ts`, `frontend/src/pages/MessagePage/Message.tsx`, `frontend/src/pages/MessagePage/message.scss`.
* **Kiểm tra Logic & Edge Cases (QA Audit):**
  - Dùng `navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })` + `RTCRtpSender.replaceTrack(screenTrack)` để chuyển luồng trực tiếp trên kết nối P2P đang mở (**không phải gọi lại, không mất tiếng**).
  - Lưu trữ `cameraVideoTrackRef` để khôi phục mượt về Camera khi tắt chia sẻ.
  - Bắt sự kiện `screenTrack.onended` để xử lý trường hợp người dùng bấm nút **"Stop sharing"** mặc định của Chrome/Edge.
  - Giải phóng toàn bộ `screenStreamRef` tracks khi kết thúc cuộc gọi (`endCallLocally`).
* **Kiểm tra UI/UX (Designer Audit):**
  - Thanh điều khiển cuộc gọi đầy đủ: **Tắt/Bật Mic**, **Tắt/Bật Camera**, **Chia sẻ màn hình** (highlight vàng `#eab308` khi đang chia sẻ), **Kết thúc**.
  - Phía người xem tự bật chế độ `screenShareMode` (`object-fit: contain` để không bị cắt chữ màn hình) kèm badge *"🖥️ Đang chia sẻ màn hình"*.

---

## 3. Ghi Chú Performance & Đề Xuất Tiếp Theo (PM Review)

1. **Bundle Size Warning (Vite):** `dist/assets/index-*.js` vừa chạm ~508 kB (gzip 155 kB). Khi sang **Nhóm 4 (Hiệu năng & DevOps)**, nên bổ sung `React.lazy()` route-level code splitting để giảm tải ban đầu xuống < 250 kB.
2. **Bước tiếp theo — Nhóm 4 (Hiệu năng & DevOps):**
   - **Task 4.1:** Nén ảnh tự động sang WebP bằng `sharp` trước khi upload Cloudinary.
   - **Task 4.2:** Web Push Notification (thông báo ngoài tab trình duyệt).
   - **Task 4.3:** Unit / Integration Test (Jest + Supertest) & GitHub Actions CI/CD.
