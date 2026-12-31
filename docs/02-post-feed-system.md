# Document Chức Năng 02: Post & Feed System (Bài Viết, Bảng Tin & Kiểm Duyệt AI)

> **Tác giả**: Senior Fullstack Developer / Solutions Architect  
> **Dự án**: E-Community (BChat)  
> **Cập nhật gần nhất**: 2026-12-17  

---

## 1. Tổng Quan Chức Năng & Kiến Trúc (Overview & Architecture)

Hệ thống Bài viết (Post System) là trái tim của mạng xã hội E-Community, cho phép người dùng đăng tải nội dung văn bản, hình ảnh, tương tác thả tim (Like/Unlike), xem chi tiết bài viết và duyệt bảng tin (Feed). Điểm đặc biệt của hệ thống là có tích hợp dịch vụ **AI Content Moderation (Sightengine API)** tự động kiểm duyệt hình ảnh tải lên để chặn ảnh nhạy cảm / bạo lực / khiêu dâm trước khi lưu vào DB.

```mermaid
graph TD
    User[User Client] -->|Create Post + Upload Image| PostController[Post Controller]
    PostController -->|Check Image Buffer| Sightengine[Sightengine Moderation AI API]
    Sightengine -->|Nudity/WAD/Offensive Score| PostController
    PostController -->|Blocked if Score >= Threshold| Reject[Return 400 Bad Request]
    PostController -->|Approved| S3Upload[Upload to Cloud Storage / S3 / Local]
    S3Upload -->|Image URL| DB[(MongoDB - Post Collection)]
    DB -->|Emit Realtime Event| Socket[Socket.io Realtime Service]
    Socket -->|Broadcast new_post| Feed[Followers Feed Screen]
```

---

## 2. Chi Tiết Kỹ Thuật Đã Triển Khai (Implemented Features & Tech Specs)

### 2.1 Backend Services & Data Schema

* **Model Schema (`backend/models/Post.js`)**:
  * `user` (ObjectId `User`, Required, Index): Người tạo bài viết.
  * `content` (String, Required): Nội dung văn bản bài viết.
  * `images` (`[String]`): Danh sách URL hình ảnh đính kèm bài viết (hỗ trợ Album nhiều ảnh).
  * `privacy` (Enum: `'public' | 'followers'`, Default: `'public'`).
  * `likes` (Array of ObjectId `User`): Danh sách người dùng đã thả tim bài viết.
  * `comments` (Array of ObjectId `Comment`): Danh sách bình luận liên quan.
  * `createdAt` (Date).

* **AI Content Moderation Service (`backend/services/contentModerationService.js`)**:
  * Kiểm duyệt ảnh tự động qua Sightengine API.
  * Tính toán chỉ số rủi ro: `nudity`, `wad` (weapon, alcohol, drugs), `offensive`.
  * Đặt ngưỡng chặn linh hoạt qua biến môi trường `SIGHTENGINE_BLOCK_THRESHOLD` (Default = `0.3`).

* **API Endpoints (`backend/routes/postRoutes.js`)**:
  | Method | Endpoint | Auth Required | Mô Tả |
  | :--- | :--- | :---: | :--- |
  | `GET` | `/api/posts/feed` | Yes | Lấy Newsfeed hỗ trợ `feed=all\|following`, `sort=latest\|trending` (Hot Score Time-Decay `G=1.5`) và **Composite Cursor Pagination** (`cursor=<createdAt hoặc hotScore>_<_id>&limit=10`), trả về `{ data, nextCursor, hasMore }`. |
  | `GET` | `/api/posts/saved` | Yes | Lấy danh sách bài viết đã Bookmark của user hiện tại (mới lưu trước). |
  | `GET` | `/api/posts/trending-tags` | No | Lấy Top 10 `#hashtag` nổi bật 7 ngày gần nhất (Aggregation Pipeline). |
  | `GET` | `/api/posts/hashtag/:tag` | Yes | Lọc bài viết theo `#hashtag` (hỗ trợ Composite Cursor Pagination). |
  | `POST` | `/api/posts` | Yes | Tạo bài viết mới hoặc **Quote Post** (`repostOf` + `quoteText`), tự động trích xuất `#hashtag` và gửi thông báo `@mention`. |
  | `GET` | `/api/posts/detail/:id` | No | Lấy chi tiết 1 bài viết kèm danh sách comment, author, bài gốc nhúng & tổng `commentsCount`. |
  | `PATCH` | `/api/posts/:id` | Yes | Chỉnh sửa bài viết (chỉ tác giả có quyền, cập nhật lại `hashtags`). |
  | `DELETE` | `/api/posts/:id` | Yes | Xóa bài viết (chỉ tác giả, xóa dây chuyền Comment, Notification, giảm `repostCount`, dọn `savedPosts`). |
  | `PUT` | `/api/posts/:id/like` | Yes | Thả tim / Bỏ thả tim bài viết (Toggle Like). |
  | `POST` | `/api/posts/:id/repost` | Yes | Đăng lại / Hủy đăng lại bài viết (chống tự repost & repost trùng, gửi thông báo `repost`). |
  | `PUT` | `/api/posts/:id/bookmark` | Yes | Lưu / Bỏ lưu bài viết atomic (`$addToSet` / `$pull`). |
  | `POST` | `/api/posts/:id/vote` | Yes | Bình chọn Poll (atomic 1 lựa chọn/user, kiểm tra `expiresAt`). |
  | `POST` | `/api/uploads/video` | Yes | Upload video ngắn tối đa `25MB` (MP4/WebM/MOV/OGG) lên Cloudinary cho bài viết. |

### 2.2 Frontend Integration

* **Feed Store (`frontend/src/stores/feedStore.ts`)**:
  * Quản lý state danh sách bài viết, chế độ tab (`feedType: 'all' | 'following'`), phân trang **Composite Cursor** (`nextCursor`, `hasMore`), chống race condition khi chuyển tab nhanh.
  * Cập nhật thời gian thực khi có ai thả tim, đăng bài mới hoặc bấm làm mới Feed.
* **UI Components**:
  * `CreatePostModal`: Modal tạo bài viết mượt mà hỗ trợ chọn & upload **nhiều ảnh cùng lúc**, **Emoji Picker** chèn biểu tượng ngay vị trí con trỏ, báo lỗi ngay lập tức nếu ảnh vi phạm tiêu chuẩn cộng đồng.
  * `Post`: Card bài viết hỗ trợ hiển thị **Album Grid (1 / 2 / 3+ ảnh kèm badge `+N`)**, bấm vào ảnh mở **Lightbox / Carousel** (lướt nút Prev/Next, phím mũi tên, ESC, dải thumbnail), **Emoji Picker** cho bình luận & trả lời bình luận con, thả tim mượt mà và bình luận lồng nhau.
  * `EmojiPickerButton` (`frontend/src/components/EmojiPicker/`): Component dùng chung 0-dependency, hỗ trợ tìm kiếm tiếng Việt/Anh, lưu danh sách dùng gần đây (`localStorage`), Dark/Gold theme BChat.

---

## 3. Hạn Chế, Lỗ Hổng & Thiếu Sót Hiện Tại (Limitations & Tech Debt)

> [!WARNING]
> Các vấn đề kiến trúc cần nâng cấp để ứng dụng chịu tải tốt khi lượng bài viết lớn.

1. ~~**Thuật Toán Feed Hiện Tại Còn Đơn Giản**~~ ✅ **Đã triển khai Tab "Đang theo dõi" (`feed=following`) & "Khám phá" (`feed=all`)** tại `HomePage` kèm nút làm mới và trạng thái rỗng.

2. **Đa Phương Tiện Nâng Cao (Video / GIF)**:
   * ~~Hiện tại mỗi bài viết chỉ hỗ trợ tối đa 1 ảnh duy nhất.~~ ✅ **Đã nâng cấp hỗ trợ Album nhiều ảnh (`images: [String]`, Grid + `+N` overlay + Lightbox Carousel).**
   * Chưa hỗ trợ tải lên video / GIF.

3. **Chưa Có Lọc Văn Bản Rác / Từ Cấm (Text Moderation)**:
   * Dịch vụ Moderation hiện mới chỉ kiểm duyệt hình ảnh qua Sightengine.
   * Văn bản bài viết chưa được kiểm duyệt các từ ngữ tục tĩu, vi phạm pháp luật hoặc spam link độc hại.

4. ~~**Vấn Đề Phân Trang (Offset Pagination Bottleneck)**~~ ✅ **Đã nâng cấp lên Composite Cursor-Based Pagination (`createdAt` + `_id`)** kết hợp compound index `{ createdAt: -1, _id: -1 }` và `{ user: 1, createdAt: -1, _id: -1 }`, loại bỏ `skip()` và `countDocuments()`.

---

## 4. Kế Hoạch Cải Tiến & Roadmap (Senior Dev Recommendations)

- [x] **Task 1 (Task 2.4)**: Chuyển API Feed sang **Composite Cursor-Based Pagination** (`createdAt` + `_id`) kèm compound index MongoDB.
- [x] **Task 2 (Task 2.4)**: Triển khai Tab **Đang theo dõi (Following Feed)** và **Khám phá (Explore Feed)** trên HomePage.
- [x] **Task 3 (Task 2.1)**: Mở rộng Post Model hỗ trợ mảng ảnh `images: [String]`, upload nhiều ảnh, bố cục Grid `+N` và Lightbox Carousel trên Frontend.
- [ ] **Task 4**: Tích hợp thư viện lọc từ cấm văn bản (Bad-words filter / OpenAI Text Moderation API).
- [x] **Task 5 (Task 6.2)**: Thêm tính năng Bookmark / Lưu bài viết yêu thích & 4 tab Profile chuẩn Threads.
- [x] **Task 6 (Task 6.1 & 6.3)**: Triển khai Repost/Quote Post, `#Hashtag` + Chủ đề nổi bật & `@Mention` realtime notification.
- [x] **Phase 18 (Task C2 — SSRF-Safe Link Preview)**: Bổ sung `GET /api/utils/link-preview?url=...` chống SSRF đa lớp (DNS + private CIDR + redirect re-check + timeout 3s + giới hạn 512 KB), lưu optional `Post.linkPreview` và hiển thị `LinkPreviewCard` chuẩn Warm Dark & Gold.
- [x] **Phase 19 (Task D2 — Drafts & Scheduled Posts)**: Mở rộng `Post.status` (`published | draft | scheduled`) & `scheduledAt`, bảo đảm Zero-Leak tuyệt đối trên Feed/Search/Hashtag/Profile/PostDetail (`404`), bổ sung `GET /api/posts/mine/drafts`, `POST /api/posts/:id/publish-now`, `POST /api/posts/internal/publish-scheduled` (`cronAuth` + quét cơ hội 60s), cùng tự lưu nháp cục bộ trên `CreatePostModal` và tab **Nháp** trên trang cá nhân.
