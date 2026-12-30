# ADR-003: Composite Cursor Pagination cho News Feed

- **Trạng thái**: Accepted
- **Ngày**: 2026-11-17
- **Phạm vi**: `backend/models/Post.js`, `backend/services/postService.js`

## Bối cảnh
Phân trang kiểu `skip()` + `limit()` + `countDocuments()` bị suy giảm hiệu năng $O(N)$ khi dữ liệu lớn và dễ gây trùng/sót bài viết khi có bài mới được đăng trong lúc người dùng đang cuộn feed.

## Quyết định
- Sử dụng **Composite Cursor** dạng `<ISO_createdAt>_<ObjectId>` kết hợp compound index `{ createdAt: -1, _id: -1 }` và `{ user: 1, createdAt: -1, _id: -1 }` trên `Post`.
- Truy vấn `limit + 1` bản ghi để tính `hasMore` mà không cần gọi `countDocuments()`.

## Hệ quả
- Độ phức tạp truy vấn ổn định $O(\log N)$, không bị nhảy bài khi cuộn vô hạn.
- Không được xóa các compound index trên `Post` hoặc quay lại dùng `skip()` cho feed chính.
