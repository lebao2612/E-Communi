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
  | `GET` | `/api/posts/feed` | Yes | Lấy Newsfeed hỗ trợ `feed=all\|following` và **Composite Cursor Pagination** (`cursor=<createdAt>_<_id>&limit=10`), trả về `{ data, nextCursor, hasMore }`. |
  | `POST` | `/api/posts` | Yes | Tạo bài viết mới (hỗ trợ multipart upload ảnh + kiểm duyệt AI). |
  | `GET` | `/api/posts/:id` | Yes | Lấy chi tiết 1 bài viết kèm danh sách comment & author. |
  | `PUT` | `/api/posts/:id` | Yes | Chỉnh sửa bài viết (chỉ tác giả có quyền). |
  | `DELETE` | `/api/posts/:id` | Yes | Xóa bài viết (chỉ tác giả có quyền). |
  | `POST` | `/api/posts/:id/like` | Yes | Thả tim / Bỏ thả tim bài viết (Toggle Like). |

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
- [ ] **Task 5**: Thêm tính năng Bookmark / Lưu bài viết yêu thích.
