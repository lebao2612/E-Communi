# ADR-002: Dual JWT + Refresh Token Rotation qua `httpOnly` Cookie

- **Trạng thái**: Accepted
- **Ngày**: 2026-11-16
- **Phạm vi**: `backend/services/authService.js`, `backend/utils/cookieOptions.js`, `frontend/src/api/axios.ts`

## Bối cảnh
Frontend (Vercel) và Backend (Render) chạy trên hai domain khác nhau (cross-site). Lưu Refresh Token trong `localStorage` dễ bị đánh cắp bởi XSS; không xoay vòng token tạo rủi ro replay attack.

## Quyết định
1. Access Token sống ngắn hạn trong bộ nhớ JS (`frontend/src/api/axios.ts`), gửi qua header `Authorization: Bearer <token>`.
2. Refresh Token được lưu trong `httpOnly` cookie với `secure: true` và `sameSite: 'none'` trên production (`process.env.RENDER === 'true'`).
3. Mỗi lần `/api/users/refresh-token` thành công sẽ xoay vòng Refresh Token mới; phát hiện tái sử dụng token cũ sẽ thu hồi phiên.
4. `app.set('trust proxy', 1)` bật ở `backend/app.js` để Express nhận diện HTTPS sau reverse proxy của Render.
5. `axios.ts` sử dụng hàng đợi `failedQueue` để tránh gọi refresh song song, đồng thời **loại trừ toàn bộ public auth routes** khỏi cơ chế auto-retry 401.

## Hệ quả
- Chống XSS đánh cắp refresh token và chống replay attack.
- Mọi public auth route mới thêm vào `userRoutes.js` **bắt buộc** phải đồng bộ vào danh sách loại trừ trong `frontend/src/api/axios.ts` (được kiểm tra tự động bởi `scripts/harness/check-architecture.mjs`).
