# Plan: Phase 12 — Messenger-Pro Group Chat (A) & Stories 24h (B)

- **Ngày**: 2026-12-30
- **Trạng thái**: Done
- **Phạm vi**: Fullstack (Backend Models/Services/Controllers/Routes/Socket.IO + Frontend Stores/Components/Pages/SCSS + MongoDB Integration & Vitest Tests + Docs/Reports)

## 1. Mục tiêu & Tiêu chí nghiệm thu
- [x] **Feature A — Messenger-Pro Conversations & Group Chat**:
  - `Conversation` schema (`type: 'direct' | 'group'`, `participants`, `admins`, `lastMessage`, `lastMessageAt`) + backward-compatible `Message` extension (`conversationId`, `readBy`, nullable `user2`, index `{ conversationId: 1, _id: -1 }`).
  - APIs `/api/conversations`: danh sách hội thoại hợp nhất (Direct 1-1 + Group) sort theo `lastMessageAt DESC` kèm preview tin cuối + unread badge; tạo nhóm; gửi/đọc/phân trang cursor tin nhóm; đánh dấu đã đọc nhóm; đổi tên/ảnh nhóm; thêm/xóa/rời nhóm (admin RBAC); hỗ trợ react/unsend tin nhóm.
  - Socket.IO realtime: `receiveGroupMessage`, `group_created`, `group_updated`, `group_typing` / `group_stop_typing`.
  - Frontend: `ConversationSidebar` (tabs `Tất cả | Cá nhân | Nhóm`, preview tin cuối, thời gian, unread badge, online dot), `CreateGroupModal`, `GroupInfoModal`, hiển thị người gửi trong bong bóng chat nhóm.
- [x] **Feature B — Stories 24h**:
  - `Story` schema với MongoDB **TTL Index** (`expiresAt` tự xóa sau 24h), `mediaType: 'image' | 'video' | 'text'`, `backgroundColor`, `viewers[]`, `reactions[]`, `privacy`.
  - APIs `/api/stories`: feed gom theo tác giả (ưu tiên bản thân & chưa xem), tạo story (tối đa 10 story active/user), ghi nhận lượt xem idempotent, thả cảm xúc emoji, xem danh sách người xem (chỉ chủ story), xóa story.
  - Frontend: `StoriesBar` trên đầu `HomePage` (Gold ring `#eab308` cho tin chưa xem), `CreateStoryModal` (Ảnh/Video hoặc Tin chữ Dark/Gold gradient), `StoryViewerModal` fullscreen (progress bar tự chạy 5s, pause/resume, phím mũi tên/Esc, reaction bar, danh sách người xem cho chủ story).
- [x] **Chất lượng & Harness**:
  - 100% file nguồn ≤ 600 dòng (`npm run harness:arch` 0 errors, 0 warnings).
  - 0 explicit `any` (`npm run lint` 0 errors), 0 `console.*` runtime ở backend.
  - Bộ test tích hợp `mongodb-memory-server` đầy đủ cho Conversations/Group Chat & Stories 24h + Vitest cho `storyStore` & `messageStore` group features.
  - Regenerate `backend/swagger-output.json`, cập nhật `docs/04-realtime-messaging.md`, viết `docs/11-stories-24h-and-group-chat.md`, `docs/PHASE-12-QA-REPORT.md`, và cập nhật `docs/SUMMARY.md`.
  - `npm run verify` PASS 100%.
