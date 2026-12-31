# Document Chức Năng 04: Realtime Messaging & Chat System (Trò Chuyện Thời Gian Thực)

> **Tác giả**: Senior Fullstack Developer / Solutions Architect  
> **Dự án**: E-Community (BChat)  
> **Cập nhật gần nhất**: 2026-12-30 (Phase 12 — Messenger-Pro Unified Inbox & Group Chat)

---

## 1. Tổng Quan Chức Năng & Kiến Trúc (Overview & Architecture)

Hệ thống Trò chuyện Thời gian thực (Realtime Messaging) cho phép người dùng nhắn tin trực tiếp (1-on-1 Chat) hoặc nhắn tin nhóm (Group Chat). Kiến trúc sử dụng **Socket.io** tích hợp middleware xác thực JWT trực tiếp ở bước Socket Handshake, quản lý trạng thái Online/Offline (Presence Tracking) thông qua mảng Socket Room cá nhân (`socket.join(userId)`).

```mermaid
graph TD
    Sender[Sender Client] -->|sendMessage via Socket.io| SocketServer[Socket.io Server]
    SocketServer -->|Verify JWT & Payload| SocketServer
    SocketServer -->|Save to Database| DB[(MongoDB - Message Collection)]
    SocketServer -->|Emit receiveMessage to receiverId room| Receiver[Receiver Client]
    SocketServer -->|Emit notification if Receiver is offline| NotifService[Notification System]
```

---

## 2. Chi Tiết Kỹ Thuật Đã Triển Khai (Implemented Features & Tech Specs)

### 2.1 Backend Services & Data Schema

* **Model Schema (`backend/models/Message.js`)**:
  * `sender` (ObjectId `User`, Required, Index): Người gửi tin nhắn.
  * `receiver` (ObjectId `User`, Required, Index): Người nhận tin nhắn (nếu chat 1-1).
  * `content` (String, Required): Nội dung tin nhắn.
  * `isRead` (Boolean, Default = false): Trạng thái đã đọc.
  * `createdAt`, `updatedAt` (Timestamps).

* **Socket.io Realtime Service (`backend/services/realtimeService.js`)**:
  * Socket Authentication Middleware: Bắt buộc gửi JWT token trong `handshake.auth.token` hoặc `headers.authorization`.
  * **Presence Tracking (Trạng thái Online/Offline)**:
    * Duy trì `Map<userId, Set<socketId>>` trên memory server.
    * Tự động broadcast sự kiện `user_online` khi người dùng kết nối socket đầu tiên.
    * Tự động broadcast sự kiện `user_offline` khi tất cả các socket tab của người dùng ngắt kết nối.
  * Socket Events:
    * `sendMessage` -> `receiveMessage`
    * `user_online`, `user_offline`, `online_users`

* **API Endpoints (`backend/routes/messageRoutes.js`)**:
  | Method | Endpoint | Auth Required | Mô Tả |
  | :--- | :--- | :---: | :--- |
  | `GET` | `/api/messages/:userId` | Yes | Lấy lịch sử tin nhắn 1-1 với một người dùng cụ thể. |
  | `POST` | `/api/messages` | Yes | Gửi tin nhắn mới qua REST API (dự phòng cho Socket). |
  | `GET` | `/api/messages/conversations` | Yes | Lấy danh sách các cuộc trò chuyện gần nhất. |
  | `PATCH` | `/api/messages/read/:senderId` | Yes | Đánh dấu tất cả tin nhắn từ sender là Đã đọc. |

### 2.2 Frontend Integration

* **Message Store (`frontend/src/stores/messageStore.ts`)**:
  * Quản lý trạng thái danh sách hội thoại, tin nhắn hiện tại và badge tin nhắn chưa đọc.
* **Presence Store (`frontend/src/stores/presenceStore.ts`)**:
  * Lắng nghe `user_online` / `user_offline` để cập nhật chấm xanh (Online dot) trên avatar bạn bè theo thời gian thực.
* **Message Page UI**:
  * Giao diện khung chat hiện đại, hỗ trợ cuộn tự động xuống tin nhắn mới nhất (`scrollIntoView`).

---

## 3. Hạn Chế, Lỗ Hổng & Thiếu Sót Hiện Tại (Limitations & Tech Debt)

> [!WARNING]
> Kiến trúc Socket hiện tại cần xử lý các bài toán Scalability & Security khi mở rộng hệ thống.

1. **Chưa Có Socket Adapter Cho Đa Server (Multi-node Scaling Limit)**:
   * **Hiện trạng**: Presence Tracking (`onlineUsers` Map) và Socket Room đang lưu hoàn toàn trên RAM của **1 Node.js process duy nhất**.
   * **Rủi ro**: Khi triển khai nhiều instance Backend (dùng Load Balancer / Kubernetes), các Socket Client thuộc các server khác nhau sẽ **KHÔNG THỂ** gửi tin nhắn realtime cho nhau.
   * **Giải pháp Senior**: Cần bắt buộc cài đặt **`@socket.io/redis-adapter`** và chuyển Presence State sang **Redis Pub/Sub & Redis Hashes**.

2. ~~**Chưa Hỗ Trợ Đính Kèm File / Ảnh Trong Chat**~~ ✅ **ĐÃ HOÀN THIỆN (Task 3.1):**
   * Schema `Message` bổ sung `attachments: [{ url, type, name, size, mimeType }]` và `messageType: 'text' | 'media' | 'system'`.
   * Endpoint `POST /api/uploads/chat` hỗ trợ upload tối đa 5 tệp (≤ 10MB/tệp: ảnh + PDF/Word/Excel/PPT/TXT/ZIP), ảnh đi qua **Sightengine AI Moderation** trước khi lưu Cloudinary.
   * UI MessagePage hỗ trợ preview trước khi gửi, Lightbox phóng to ảnh, thẻ tải file đính kèm, và tích hợp `EmojiPickerButton`.

3. ~~**Chưa Có Typing Indicator (Đang nhập tin nhắn...)**~~ ✅ **ĐÃ HOÀN THIỆN (Task 3.2):**
   * Socket events `typing` / `stop_typing` → `user_typing` / `user_stop_typing` kèm tự hủy khi ngắt kết nối (`disconnect`) và safety timeout 5s phía client.
   * Hiệu ứng bong bóng 3 chấm nảy chuẩn BChat + dòng *"Đang nhập tin nhắn..."* trên header hội thoại.

4. **Chưa Có Mã Hóa Đầu Đọc (End-to-End Encryption - E2EE)**:
   * Tin nhắn lưu dạng plain text trong MongoDB. Cần cân nhắc mã hóa dữ liệu nhạy cảm ở mức database.

5. **Trạng Thái Đã Đọc (Read Receipts) Chưa Realtime**:
   * Khi người nhận mở khung chat, người gửi chưa nhận được tín hiệu realtime `message_read` ngay lập tức để chuyển icon 1 tích sang 2 tích xanh.

---

## 4. Kế Hoạch Cải Tiến & Roadmap (Senior Dev Recommendations)

- [x] **Task 1**: Tích hợp `@socket.io/redis-adapter` và Redis Pub/Sub để hỗ trợ Horizontal Scaling nhiều backend instances.
- [x] **Task 2**: Bổ sung tính năng đính kèm ảnh, file & voice messages vào tin nhắn chat.
- [x] **Task 3**: Thêm Socket Event `typing` / `stop_typing` (và `group_typing` / `group_stop_typing` cho nhóm).
- [x] **Task 4**: Hỗ trợ Read Receipts & Unread badge realtime cho cả chat 1-1 lẫn Group Chat.
- [x] **Task 5**: Thêm tính năng Thu hồi tin nhắn (`unsend`), Emoji Reactions (`react`) cho cả 1-1 và Group Chat.
- [x] **Task 6 (Phase 12)**: Triển khai **Messenger-Pro Unified Conversations Sidebar & Group Chat** — xem chi tiết đầy đủ tại [docs/11-stories-24h-and-group-chat.md](./11-stories-24h-and-group-chat.md) và [docs/PHASE-12-QA-REPORT.md](./PHASE-12-QA-REPORT.md).

---

## 5. Cập Nhật Phase 12 — Messenger-Pro Unified Inbox & Group Chat (2026-12-30)

* **Zero-Migration Unified Inbox (`GET /api/conversations`)**:
  * Gộp trực tiếp lịch sử chat 1-1 hiện có (aggregation trên `Message` với `conversationId: null`) cùng các nhóm chat (`Conversation` collection) theo `lastMessageAt DESC`, kèm `lastMessage` preview, timestamp rút gọn và badge `unreadCount`.
  * Hỗ trợ tìm kiếm & lọc `Tất cả / Cá nhân / Nhóm` trên `ConversationSidebar`.
* **Group Chat Full Lifecycle (`/api/conversations/groups/*`)**:
  * Tạo nhóm mới (≥ 2 thành viên), nhắn tin text/media/voice, cursor pagination, reaction, unsend, đánh dấu đã đọc (`readBy[]`).
  * Phân quyền Admin/Member: đổi tên/avatar nhóm, thêm/xóa thành viên, rời nhóm (tự động chuyển quyền Admin cho thành viên kế tiếp nếu Admin cuối cùng rời nhóm).
  * Realtime events mới: `receiveGroupMessage`, `group_created`, `group_updated`, `group_removed`, `group_typing`, `group_stop_typing`.
* **Schema & Indexes**:
  * `backend/models/Conversation.js` (`{ participants: 1, lastMessageAt: -1 }`, `{ type: 1, lastMessageAt: -1 }`).
  * `backend/models/Message.js` mở rộng `conversationId` + `readBy[]` + compound index `{ conversationId: 1, _id: -1 }`.

---

## 6. Cập Nhật Phase 17 — Messenger Pro (Tasks B1, B2 & B3, 2026-12-31)

- **Story Reply → Direct Message (`Task B1`)**:
  - `Message.js` bổ sung trường nhúng `storyReply` (`storyId`, `mediaUrl`, `mediaType`, `caption`, `backgroundColor`, `ownerId`, `expiresAt`) lưu snapshot ngữ cảnh Story bền vững kể cả sau 24h.
  - `POST /api/stories/:id/reply` kiểm tra block 2 chiều & quyền riêng tư Story, tạo DM 1-1 và phát `receiveMessage` realtime; `MessageBubble.tsx` hiển thị thẻ trích dẫn Story (bấm mở `/?openStory=<id>` khi còn hạn hoặc hiển thị *"Tin đã hết hạn"*).
- **Tìm kiếm tin nhắn trong hội thoại & Kho lưu trữ Ảnh/File/Link (`Task B2`)**:
  - Tạo service `backend/services/chatArchiveService.js` hỗ trợ tìm kiếm Tiếng Việt không dấu (`buildAccentInsensitiveRegex`) trên cả nội dung tin nhắn lẫn tên tệp đính kèm, và lọc kho lưu trữ theo 3 tab `media` (ảnh/video), `files` (tài liệu/audio), `links` (URL rút trích tự động, phân trang cursor).
  - API mới: `GET /api/messages/search`, `GET /api/messages/shared-media`, `GET /api/conversations/:conversationId/messages/search`, `GET /api/conversations/:conversationId/shared-media` (kiểm tra chặt quyền thành viên nhóm).
  - Frontend: `ChatSearchBar.tsx` (tìm nhanh + nhảy & highlight tin nhắn trong khung chat) và `SharedMediaDrawer.tsx` (Drawer 3 tab Ảnh/Video · Tệp · Liên kết).
- **Chỉnh sửa tin nhắn (cửa sổ 15 phút) & Ghim tin nhắn (`Task B3`)**:
  - `Message.js` thêm `editedAt`, `pinnedAt`, `pinnedBy`; `Conversation.js` thêm `pinnedMessages[]` (tối đa 5 tin ghim).
  - Tạo service `backend/services/messageMutationService.js` + API `PATCH /api/messages/:id`, `GET /api/messages/pinned/:friendId`, `POST/DELETE /api/messages/:id/pin`, `GET /api/conversations/:conversationId/pinned`, `POST/DELETE /api/conversations/:conversationId/pin/:messageId`.
  - Đồng bộ realtime qua Socket.IO (`message_edited`, `conversation_pinned_updated`, `direct_pinned_updated`); thu hồi tin nhắn tự động gỡ ghim sạch sẽ; UI hỗ trợ `PinnedMessagesBanner.tsx`, nhãn `Đã chỉnh sửa` và chế độ sửa ngay trên `ChatComposer.tsx`.
