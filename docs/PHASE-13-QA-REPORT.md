# BÁO CÁO KỸ THUẬT & KIỂM THỬ GIAI ĐOẠN 13 (SENTRY OBSERVABILITY FE + BE)

> **Dự án**: E-Community (BChat)  
> **Ngày hoàn thành**: 2026-12-30  
> **Phạm vi**: Nhóm 3 — Tích hợp Sentry Free Tier cho Backend (`@sentry/node`) & Frontend (`@sentry/react`), PII Scrubbing, Truy vết chéo `X-Request-Id`, Hướng dẫn tự cấu hình Cron Ping Uptime  
> **Trạng thái QA**: ✅ **100% PASS** (`npm run verify` xanh toàn bộ)

---

## 1. Tổng Kết Cổng Kiểm Chứng Tự Động

| Cổng kiểm chứng | Lệnh thực thi | Kết quả |
| :--- | :--- | :--- |
| Backend Syntax | `npm run harness:syntax` | ✅ 97/97 file JS backend hợp lệ |
| Architecture & File Budgets | `npm run harness:arch` | ✅ **0 errors, 0 warnings** (100% file nguồn ≤ 600 dòng) |
| Env & Swagger Sync | `npm run harness:env` & `harness:swagger` | ✅ Đồng bộ BE (31 keys), FE (14 keys), **82 paths / 12 API domains** |
| ESLint (BE + FE) | `npm run lint` | ✅ BE **0 errors, 0 warnings**; FE **0 errors** (`no-explicit-any: error`) |
| Backend Jest (Unit + Real MongoDB) | `npm run test:backend` | ✅ **9/9 suites — 69/69 tests PASS** |
| Frontend Vitest | `npm run test:frontend` | ✅ **11/11 files — 29/29 tests PASS** |
| Frontend Production Build | `npm run build:frontend` | ✅ `tsc && vite build` **0 lỗi** (`5.46s`) |

---

## 2. Chi Tiết Kiểm Thử Tự Động Mới Bổ Sung

### Backend (`backend/tests/sentry-observability.test.js` — 5 test cases)
1. `parseSampleRate` xử lý an toàn giá trị hợp lệ, rỗng, âm, > 1 và NaN (fallback `0.1`).
2. `initSentry` tự động tắt sạch (`false`) khi thiếu `SENTRY_DSN` hoặc trong môi trường test.
3. `scrubSentryEvent` xóa sạch `authorization`, `cookie`, `password`, `otp`, `refreshToken`, `apiKey` nhưng giữ nguyên `x-request-id`, `username`, `statusCode`.
4. `errorHandler` chỉ đẩy lỗi `5xx` lên Sentry (kèm `requestId` & `sentryEventId`), bỏ qua hoàn toàn lỗi client `4xx` để bảo vệ Free Tier quota, và không gửi trùng nếu `res.sentry` đã được `setupExpressErrorHandler` ghi nhận.
5. `GET /health/ready` trả về `checks.sentry.enabled` mà không rò rỉ DSN.

### Frontend (`frontend/src/monitoring/__tests__/sentry.test.ts` — 4 test cases)
1. `parseFrontendSampleRate` fallback an toàn với mọi giá trị ngoài `[0, 1]`.
2. `initFrontendSentry` no-op an toàn khi thiếu DSN hoặc ở chế độ test.
3. `scrubFrontendEvent` che giấu `authorization`, `password`, `refreshToken`, `token` và chuỗi `Bearer ...` trong breadcrumbs.
4. `ErrorBoundary` tự bắt render crash từ component con, gọi `captureFrontendException`, và hiển thị `Mã sự cố: <sentryEventId>` trên giao diện fallback.

---

## 3. Lưu Ý Triển Khai Cloud (Render + Vercel)
- Đã bổ sung `"sentry-trace"` và `"baggage"` vào `cors({ allowedHeaders })` trong `backend/app.js` để Distributed Tracing hoạt động trơn tru giữa Vercel ↔ Render không bị lỗi CORS preflight.
- Chi tiết từng bước lấy DSN dán vào Render/Vercel và cách tự cài Cron Ping miễn phí trên `cron-job.org` / `UptimeRobot` xem tại [docs/12-sentry-observability-and-uptime.md](./12-sentry-observability-and-uptime.md).
