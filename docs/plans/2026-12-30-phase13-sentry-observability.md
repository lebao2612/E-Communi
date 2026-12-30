# Kế Hoạch Triển Khai Phase 13 — Sentry Observability (BE + FE Free Tier) & Uptime Runbook

> **Ngày lập kế hoạch**: 2026-12-30  
> **Phạm vi**: Tích hợp Sentry Free Tier cho cả Backend (Express 5 + Node.js + Pino) và Frontend (React 19 + Vite + TypeScript + ErrorBoundary + Axios) + hướng dẫn tự cấu hình Cron Ping Uptime trên web.

## 1. Nguyên Tắc Thiết Kế & Ràng Buộc Kiến Trúc
- **Opt-in an toàn (Zero-Noise)**: Khi `SENTRY_DSN` / `VITE_SENTRY_DSN` chưa thiết lập hoặc chạy test (`NODE_ENV=test` / `JEST_WORKER_ID`), SDK tự tắt sạch (no-op), không tạo lỗi hay gửi request mạng.
- **Tối ưu hạn mức Free Tier (5,000 error events / tháng)**:
  - Chỉ đẩy lỗi server **5xx** (`statusCode >= 500`), bỏ qua hoàn toàn lỗi nghiệp vụ 4xx (`400/401/403/404/409/429`).
  - `tracesSampleRate` mặc định `0.1` (10%, chỉnh được qua env).
  - Bỏ qua nhiễu trình duyệt phổ biến (`ResizeObserver loop`, `AbortError`, tiện ích trình duyệt).
- **Bảo mật & Che giấu PII**: `sendDefaultPii: false`, bộ lọc `beforeSend` xóa sạch `authorization`, `cookie`, `set-cookie`, `password`, `refreshToken`, `accessToken`, `otp` trước khi rời máy chủ / trình duyệt.
- **Truy vết chéo FE ↔ BE qua `X-Request-Id`**: Axios interceptor bắt lỗi HTTP 5xx từ API, đính kèm `x-request-id` lên Sentry Frontend, khớp 1-1 với tag `request_id` trên Sentry Backend & Pino logs.

## 2. Hạng Mục Thực Hiện
1. **Cài đặt SDK**: `@sentry/node` trong `backend/` và `@sentry/react` trong `frontend/`.
2. **Backend (`backend/config/sentry.js`, `server.js`, `app.js`, `middleware/errorHandler.js`, `middleware/requestContext.js`, `.env.example`)**:
   - Khởi tạo Sentry sớm nhất trong `server.js` (ngay sau `dotenv.config()`), tự bắt `unhandledRejection` / `uncaughtException`, `flushSentry(2000)` khi graceful shutdown (`SIGTERM`/`SIGINT`).
   - Gắn `setupExpressErrorHandler` + chống gửi trùng trong `errorHandler.js` (chỉ bắt `statusCode >= 500`).
   - Gắn tag `request_id` trong `requestContext.js` và trạng thái `checks.sentry.enabled` trong `GET /health/ready`.
3. **Frontend (`frontend/src/monitoring/sentry.ts`, `index.tsx`, `ErrorBoundary.tsx`, `stores/authStore.ts`, `api/axios.ts`, `vite.config.ts`, `.env.example`)**:
   - Khởi tạo `@sentry/react` trước khi mount React root.
   - Tích hợp `ErrorBoundary` gửi crash lên Sentry và hiển thị `Mã sự cố (Event ID)` trên màn hình lỗi để người dùng báo nhanh.
   - Đồng bộ `Sentry.setUser` (`id`, `username`, `role`) theo `authStore` (xóa khi logout).
   - Bắt lỗi 5xx từ backend trong `axios.ts` kèm `x-request-id`.
4. **Kiểm thử tự động**:
   - `backend/tests/sentry-observability.test.js` (Jest).
   - `frontend/src/monitoring/__tests__/sentry.test.ts` (Vitest).
5. **Tài liệu & Báo cáo**:
   - `docs/12-sentry-observability-and-uptime.md` (kiến trúc + hướng dẫn lấy DSN dán lên Render/Vercel + hướng dẫn tự cài Cron Ping miễn phí trên cron-job.org / UptimeRobot).
   - `docs/PHASE-13-QA-REPORT.md`, cập nhật `docs/09-system-architecture-devops.md` và `docs/SUMMARY.md`.
6. **Nghiệm thu**: Chạy `npm run verify` đạt 100% xanh.
