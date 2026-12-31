# Document Chức Năng 11: Messenger-Pro Group Chat & Stories 24h (Giai Đoạn 12)

> **Dự án**: E-Community (BChat)  
> **Cập nhật**: 2026-12-30  
> **Phạm vi**: Feature A (Hội thoại hợp nhất & Nhắn tin nhóm) + Feature B (Stories 24h với MongoDB TTL Index)

---

## 1. Feature A — Messenger-Pro Unified Inbox & Group Chat

### 1.1 Kiến trúc Dữ liệu & Tương thích ngược (Zero-Migration)
- **Model mới `Conversation`** (`backend/models/Conversation.js`):
  - `type`: `'direct' | 'group'`
  - `name` (≤ 80 ký tự), `avatar`, `participants[]`, `admins[]`, `createdBy`, `lastMessage`, `lastMessageAt`.
  - Compound Index: `{ participants: 1, lastMessageAt: -1 }`, `{ type: 1, lastMessageAt: -1 }`.
- **Mở rộng `Message`** (`backend/models/Message.js`):
  - Bổ sung `conversationId` (mặc định `null` cho chat 1-1 cũ), `readBy[]` (đánh dấu đã đọc trong nhóm), cho phép `user2: null` với tin nhắn nhóm.
  - Compound Index: `{ conversationId: 1, _id: -1 }`, `{ user1: 1, user2: 1, _id: -1 }`, `{ user2: 1, isRead: 1, user1: 1 }`.
  - Toàn bộ tin nhắn 1-1 hiện có trên MongoDB Atlas được tổng hợp tự động vào inbox hợp nhất qua Aggregation Pipeline mà **không cần migrate dữ liệu cũ**.

### 1.2 REST API (`/api/conversations`) & Realtime Socket.IO
| Method & Endpoint | Chức năng | Quyền |
| :--- | :--- | :--- |
| `GET /api/conversations` | Lấy danh sách hội thoại hợp nhất (1-1 + Nhóm) sort theo `lastMessageAt DESC`, kèm `lastMessage` preview & `unreadCount` | Auth |
| `POST /api/conversations/group` | Tạo nhóm chat (tối thiểu 3 thành viên, tối đa 50) + sinh tin nhắn hệ thống | Auth |
| `GET /api/conversations/:conversationId/messages` | Tải lịch sử tin nhắn nhóm phân trang cursor (`limit`, `before`) | Thành viên nhóm |
| `POST /api/conversations/:conversationId/messages` | Gửi tin nhắn nhóm (text, ảnh/video/file/voice, replyTo) & đẩy realtime | Thành viên nhóm |
| `PATCH /api/conversations/:conversationId/read` | Đánh dấu đã đọc toàn bộ tin chưa đọc trong nhóm (`$addToSet` `readBy`) | Thành viên nhóm |
| `PATCH /api/conversations/:conversationId` | Đổi tên / ảnh đại diện nhóm | Admin nhóm |
| `POST /api/conversations/:conversationId/members` | Thêm thành viên vào nhóm | Admin nhóm |
| `DELETE /api/conversations/:conversationId/members/:memberId` | Mời thành viên ra (Admin) hoặc tự rời nhóm (tự kế nhiệm admin nếu admin cuối rời; tự giải tán nhóm rỗng) | Admin / Bản thân |

- **Socket.IO Events mới**: `receiveGroupMessage`, `group_created`, `group_updated`, `group_removed`, `group_typing` / `group_stop_typing` → `group_user_typing` / `group_user_stop_typing`, đồng bộ `message_reaction_updated` và `message_unsent` cho cả chat nhóm.

### 1.3 Frontend Components
- `ConversationSidebar.tsx`: Bộ lọc `Tất cả | Cá nhân | Nhóm`, nút `+ Nhóm`, preview tin nhắn cuối (`Bạn: ...` / `Tên thành viên: ...`), thời gian tương đối, huy hiệu số tin chưa đọc màu Vàng Gold (`#eab308`), chấm xanh online và mục `Khám phá trò chuyện`.
- `CreateGroupModal.tsx`: Form tạo nhóm với tìm kiếm & chọn nhiều thành viên.
- `GroupInfoModal.tsx`: Xem danh sách thành viên, đổi tên nhóm, thêm/mời ra thành viên (Admin), rời nhóm.
- `useGroupChat.ts` & `useVoiceRecorder.ts`: Hỗ trợ đầy đủ gửi text, tệp đính kèm, tin nhắn thoại, reply, reaction và thu hồi trong nhóm.

---

## 2. Feature B — Stories 24h (MongoDB TTL Index)

### 2.1 Kiến trúc Dữ liệu & TTL Tự Hủy Sau 24 Giờ
- **Model mới `Story`** (`backend/models/Story.js`):
  - `user`, `mediaUrl`, `mediaType` (`'image' | 'video' | 'text'`), `caption` (≤ 300 ký tự), `backgroundColor`, `privacy` (`'public' | 'followers'`).
  - `viewers: [{ user, viewedAt }]`, `reactions: [{ user, emoji, createdAt }]`, `createdAt`, `expiresAt` (`createdAt + 24h`).
  - **MongoDB TTL Index**: `storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })` — MongoDB tự động dọn sạch story hết hạn sau đúng 24 giờ.
  - **Giới hạn chống spam**: tối đa 10 story đang hoạt động/người dùng.

### 2.2 REST API (`/api/stories`)
| Method & Endpoint | Chức năng | Quyền |
| :--- | :--- | :--- |
| `GET /api/stories/feed` | Lấy story đang còn hạn gom nhóm theo tác giả (ưu tiên bản thân → chưa xem → đã xem), lọc privacy & block/mute/suspend | Auth |
| `POST /api/stories` | Đăng tin 24h mới (Tin chữ có gradient hoặc Ảnh/Video) | Auth |
| `POST /api/stories/:id/view` | Ghi nhận lượt xem idempotent (`$ne` chống trùng, bỏ qua tự xem) | Auth |
| `POST /api/stories/:id/react` | Thả / đổi / gỡ cảm xúc emoji (`❤️ 🔥 😂 😮 👏 😍`) | Auth |
| `GET /api/stories/:id/viewers` | Xem danh sách người đã xem kèm cảm xúc của từng người | Chỉ tác giả (403 nếu khác) |
| `DELETE /api/stories/:id` | Xóa tin trước hạn 24h | Chỉ tác giả (403 nếu khác) |

### 2.3 Frontend Components
- `storyStore.ts`: Zustand store quản lý feed gom nhóm, trạng thái `hasUnseen`, lượt xem và cảm xúc.
- `StoriesBar.tsx`: Thanh cuộn ngang đặt ngay trên đầu `HomePage` với nút `Tạo tin` và vòng tròn viền Vàng Gold (`#eab308`) cho tin chưa xem.
- `CreateStoryModal.tsx`: 2 chế độ **Tin chữ** (6 màu gradient Dark/Gold) và **Ảnh / Video** (≤ 25MB), có khung xem trước trực tiếp & chọn quyền riêng tư.
- `StoryViewerModal.tsx`: Trình xem toàn màn hình với thanh tiến trình tự chạy 5s (video chạy hết tự chuyển), phím tắt (`ArrowLeft`, `ArrowRight`, `Space`, `Escape`), thanh thả cảm xúc nhanh và ngăn kéo `Người đã xem` cho tác giả.

---

## 5. Cập Nhật Phase 16 & 17 — Dọn Cloudinary Story Hết Hạn (A3) & Reply Story → DM (B1)

- **Tách TTL hiển thị vs TTL xóa cứng DB (`Task A3`)**:
  - `backend/models/Story.js` tách `expiresAt` (+24h — ẩn khỏi feed & API người dùng) và `purgeAt` (`expiresAt + 24h` — TTL index fail-safe `{ purgeAt: 1 }, { expireAfterSeconds: 0 }`) kèm trường `mediaCleanedAt` + index `{ expiresAt: 1, mediaCleanedAt: 1 }`.
  - `storyService.cleanupExpiredStoriesMedia()` quét tin quá hạn 24h, gọi `cloudinaryCleanupService.destroyCloudinaryUrls()` xóa sạch ảnh/video trên Cloudinary rồi xóa bản ghi hoàn toàn idempotent.
  - Mở endpoint nội bộ `POST /api/stories/internal/cleanup-expired` bảo vệ bằng `backend/middleware/cronAuth.js` (so sánh `CRON_SECRET` timing-safe với `crypto.timingSafeEqual`, fail-closed `503` nếu chưa cấu hình), đồng thời chạy quét nền cơ hội tối đa 30 phút/lần trong `getStoryFeed`.
- **Trả lời Story gửi thẳng vào Chat 1-1 (`Task B1`)**:
  - `StoryViewerModal.tsx` bổ sung ô **"Trả lời tin..."** cho người xem (tự tạm dừng thanh tiến trình & video khi đang nhập, bỏ qua phím tắt Space/Arrow khi đang gõ), gọi `POST /api/stories/:id/reply` và đồng bộ thẳng vào `useMessageStore`.
