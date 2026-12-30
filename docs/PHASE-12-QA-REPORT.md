# BÁO CÁO KỸ THUẬT & KIỂM THỬ GIAI ĐOẠN 12 (MESSENGER-PRO GROUP CHAT & STORIES 24H)

> **Dự án**: E-Community (BChat)  
> **Ngày hoàn thành**: 2026-12-30  
> **Phạm vi**: Feature A (Unified Inbox + Group Chat) & Feature B (Stories 24h TTL)  
> **Trạng thái QA**: ✅ **100% PASS** (`npm run verify` xanh toàn bộ)

---

## 1. Tổng Kết Kiểm Thử Tự Động & Chất Lượng Harness

| Cổng kiểm chứng | Lệnh thực thi | Kết quả |
| :--- | :--- | :--- |
| Backend Syntax | `npm run harness:syntax` | ✅ 95/95 file JS backend hợp lệ |
| Architecture & File Budgets | `npm run harness:arch` | ✅ **0 errors, 0 warnings** (100% file nguồn ≤ 600 dòng, layering sạch) |
| Env & Swagger Sync | `npm run harness:env` & `harness:swagger` | ✅ Đồng bộ BE (27 keys), FE (5 keys), **82 paths / 12 API domains** |
| ESLint (BE + FE) | `npm run lint` | ✅ BE **0 errors, 0 warnings**; FE **0 errors** (`no-explicit-any: error`) |
| Backend Jest (Unit + Real MongoDB) | `npm run test:backend` | ✅ **8/8 suites — 64/64 tests PASS** |
| Frontend Vitest | `npm run test:frontend` | ✅ **10/10 files — 25/25 tests PASS** |
| Frontend Production Build | `npm run build:frontend` | ✅ `tsc && vite build` **0 lỗi** (283 modules, `5.17s`) |

---

## 2. Chi Tiết Kiểm Thử Tích Hợp Trên MongoDB Thật (`mongodb-memory-server`)

Suite mới `backend/tests/integration/phase12-group-and-stories.integration.test.js` đã kiểm chứng trực tiếp trên engine MongoDB thật:
1. **Kiểm chứng Index thực tế**:
   - `Conversation`: `{ participants: 1, lastMessageAt: -1 }`.
   - `Message`: `{ conversationId: 1, _id: -1 }`, `{ user1: 1, user2: 1, _id: -1 }`, `{ user2: 1, isRead: 1, user1: 1 }`.
   - `Story`: TTL index `{ expiresAt: 1 }` với `expireAfterSeconds: 0`.
2. **Vòng đời Group Chat & Unified Inbox**:
   - Chặn tạo nhóm dưới 3 người (`400`), tạo nhóm thành công (`201`) + sinh tin nhắn hệ thống chào mừng.
   - Chặn người ngoài nhóm đọc/gửi tin (`403`).
   - Inbox hợp nhất (`GET /api/conversations`) ghép chính xác cả Direct 1-1 lẫn Group theo `lastMessageAt DESC` kèm `unreadCount`.
   - Đánh dấu đã đọc nhóm (`PATCH /api/conversations/:id/read`), thả reaction (`PUT /api/messages/:id/react`), thu hồi tin nhóm (`DELETE /api/messages/:id`).
   - RBAC Admin nhóm: chặn thành viên thường đổi tên (`403`), Admin đổi tên/thêm thành viên (`200`), và tự động chuyển quyền Admin khi Admin cuối rời nhóm.
3. **Vòng đời Stories 24h**:
   - Chặn tin chữ rỗng (`400`), tạo tin chữ & tin ảnh (`201`).
   - Feed tự động ẩn story hết hạn (`expiresAt < now`) và áp dụng đúng quyền riêng tư `followers` vs `public`.
   - Ghi nhận lượt xem idempotent (xem 2 lần vẫn tính 1 lượt), thả/gỡ cảm xúc emoji, bảo vệ danh sách `viewers` và nút xóa chỉ dành cho tác giả (`403` cho người khác).

---

## 3. Chi Tiết Kiểm Thử Frontend (Vitest)
- `frontend/src/stores/__tests__/storyStore.test.ts`: Kiểm thử `fetchStoryFeed`, `prependOwnStory`, cập nhật `viewedByMe`/`hasUnseen` khi xem, `reactToStory`, và `deleteStory` tự dọn nhóm rỗng.
- `frontend/src/stores/__tests__/messageStore.group.test.ts`: Kiểm thử sắp xếp hội thoại hợp nhất theo `lastMessageAt`, tăng `unreadCount` cho phòng nhóm chưa mở, `resetGroupUnread`, đổi tên nhóm, reaction, thu hồi và xóa nhóm khi rời.

---

## 4. Các File Chính Đã Tạo & Cập Nhật
- **Backend**: `models/Conversation.js`, `models/Story.js`, `models/Message.js`, `middleware/conversationValidation.js`, `middleware/storyValidation.js`, `services/conversationService.js`, `services/storyService.js`, `services/messageService.js`, `services/realtimeService.js`, `controllers/conversationController.js`, `controllers/storyController.js`, `routes/conversationRoutes.js`, `routes/storyRoutes.js`, `app.js`, `swagger-generator.js`, `swagger-output.json`.
- **Frontend**: `types/message.tsx`, `types/story.ts`, `stores/messageStore.ts`, `stores/realtimeStore.ts`, `stores/storyStore.ts`, `scripts/message.ts`, `scripts/message/useGroupChat.ts`, `scripts/message/useVoiceRecorder.ts`, `pages/MessagePage/Message.tsx`, `pages/MessagePage/components/{ConversationSidebar,CreateGroupModal,GroupInfoModal,MessageBubble}.tsx`, `pages/MessagePage/message.scss`, `components/Stories/{StoriesBar,CreateStoryModal,StoryViewerModal}.tsx`, `components/Stories/Stories.scss`, `pages/HomePage/Home.tsx`.
