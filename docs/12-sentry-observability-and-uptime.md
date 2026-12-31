# Document Chức Năng 12: Sentry Error Tracking (BE + FE Free Tier) & Uptime Cron Guide

> **Dự án**: E-Community (BChat)  
> **Giai đoạn**: Phase 13 (Nhóm 3 — Observability & Production Stability)  
> **Cập nhật gần nhất**: 2026-12-30  

---

## 1. Tổng Quan Kiến Trúc Giám Sát Lỗi (Sentry End-to-End Architecture)

Hệ thống tích hợp **Sentry Free Tier** (`@sentry/node` v11 cho Backend Express 5 + `@sentry/react` v11 cho Frontend React 19/Vite) theo cơ chế **Opt-in an toàn** (chỉ kích hoạt khi khai báo `DSN`, tự tắt sạch ở môi trường local dev và CI/test) và **truy vết chéo FE ↔ BE thông qua `X-Request-Id`**.

```mermaid
flowchart LR
    User[Người dùng trên Vercel FE] -->|Render crash| EB[ErrorBoundary.tsx]
    User -->|API 5xx| AX[Axios Interceptor]
    EB -->|captureFrontendException| SFE[Sentry Frontend Project]
    AX -->|status >= 500 + x-request-id| SFE
    AX -->|HTTPS + sentry-trace/baggage| API[Express 5 Backend on Render]
    API -->|attachRequestScope X-Request-Id| RC[requestContext.js]
    API -->|5xx unhandled error| SEH[setupSentryExpressErrorHandler + errorHandler.js]
    API -->|unhandledRejection / uncaughtException| SRV[server.js]
    SEH -->|captureBackendException + scrub PII| SBE[Sentry Backend Project]
    SRV -->|capture + flushSentry 2s| SBE
```

---

## 2. Cơ Chế Bảo Vệ Hạn Mức Free Tier & Quyền Riêng Tư (Quota & PII Hygiene)

Gói **Sentry Free (Developer)** cung cấp **5,000 error events / tháng** và **10,000 performance transactions / tháng**. Kiến trúc tích hợp được tối ưu ngay từ đầu để không bao giờ bị cạn quota hay rò rỉ dữ liệu nhạy cảm:

1. **Chỉ bắt lỗi nghiêm trọng (5xx & Crash thật)**:
   - Backend (`errorHandler.js` & `setupSentryExpressErrorHandler`): **chỉ gửi lỗi `statusCode >= 500`**, bỏ qua hoàn toàn lỗi nhập liệu/phân quyền 4xx (`400`, `401`, `403`, `404`, `409`, `429`).
   - Frontend (`axios.ts`): **chỉ gửi lỗi HTTP `status >= 500`** và lỗi render crash không kiểm soát tại `ErrorBoundary`.
   - Danh sách `IGNORED_BROWSER_ERRORS` tự lọc nhiễu trình duyệt (`ResizeObserver loop`, `AbortError`, `ChunkLoadError`).
2. **Chống gửi trùng (Exactly-Once Capture)**:
   - Backend kiểm tra `res.sentry` từ `Sentry.setupExpressErrorHandler(app)` trước khi fallback sang `captureBackendException` trong `errorHandler.js`, đảm bảo mỗi sự cố 500 chỉ tạo đúng 1 event.
3. **Tỷ lệ lấy mẫu tiết kiệm (`tracesSampleRate = 0.1`)**:
   - Mặc định chỉ lấy mẫu **10%** traffic performance tracing (chỉnh được qua biến môi trường `SENTRY_TRACES_SAMPLE_RATE` / `VITE_SENTRY_TRACES_SAMPLE_RATE`).
   - `tracePropagationTargets` phía Frontend chỉ gắn header `sentry-trace` / `baggage` cho `localhost` và đúng origin của `REACT_APP_API_URL`, tuyệt đối không rò header sang Cloudinary hay Google.
   - `backend/app.js` đã bổ sung `"sentry-trace"` và `"baggage"` vào `cors({ allowedHeaders })` để tránh lỗi CORS preflight trên Render ↔ Vercel.
4. **Che giấu dữ liệu nhạy cảm (`sendDefaultPii: false` + `beforeSend` Scrubbing)**:
   - Tự động thay thế thành `"[Filtered]"` cho mọi key nhạy cảm (`authorization`, `cookie`, `set-cookie`, `password`, `currentPassword`, `newPassword`, `confirmPassword`, `refreshToken`, `accessToken`, `token`, `otp`, `secret`, `apiKey`) và mọi chuỗi `Bearer <jwt>` trong breadcrumbs.
   - Gắn User Context tối giản (`id`, `username`, `role` — **không gắn email/mật khẩu**) qua `authStore.ts` (tự xóa khi logout).
5. **Kiểm tra nhanh trạng thái bật/tắt qua Health Check**:
   - `GET /health/ready` trả về `checks.sentry.enabled: true | false` (chỉ là boolean, tuyệt đối không lộ DSN).

---

## 3. Chi Tiết File Đã Triển Khai

### Backend
- `backend/config/sentry.js`: `initSentry`, `isSentryEnabled`, `attachRequestScope`, `captureBackendException`, `setupSentryExpressErrorHandler`, `flushSentry`, `scrubSentryEvent`, `parseSampleRate`.
- `backend/server.js`: gọi `initSentry()` trước `require('./app')`; bắt `unhandledRejection` / `uncaughtException`; gọi `flushSentry(2000)` khi graceful shutdown (`SIGTERM` / `SIGINT`).
- `backend/middleware/requestContext.js`: gắn tag `request_id` (`X-Request-Id`) lên Sentry isolation scope.
- `backend/middleware/errorHandler.js`: bắt lỗi 5xx chống trùng và trả kèm `sentryEventId` trong JSON response.
- `backend/app.js`: cho phép header `sentry-trace`, `baggage` trong CORS; gắn `setupSentryExpressErrorHandler(app)`; hiển thị `checks.sentry.enabled` trong `GET /health/ready`.
- `backend/.env.example`: khai báo 4 biến `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_RELEASE`.

### Frontend
- `frontend/src/monitoring/sentry.ts`: `initFrontendSentry`, `isFrontendSentryEnabled`, `captureFrontendException`, `setSentryUser`, `scrubFrontendEvent`, `parseFrontendSampleRate`.
- `frontend/src/index.tsx`: gọi `initFrontendSentry()` trước khi mount React root.
- `frontend/src/components/ErrorBoundary/ErrorBoundary.tsx` & `.scss`: tự đẩy crash React lên Sentry và hiển thị `Mã sự cố: <sentryEventId>` ngay trên thẻ báo lỗi.
- `frontend/src/stores/authStore.ts`: tự động đồng bộ `setSentryUser(user)` khi đăng nhập/refresh và `setSentryUser(null)` khi đăng xuất.
- `frontend/src/api/axios.ts`: tự bắt API 5xx kèm `requestId` (`x-request-id`) và `serverSentryEventId`.
- `frontend/vite.config.ts` & `frontend/.env.example`: map đầy đủ biến môi trường `VITE_SENTRY_*`, `REACT_APP_SENTRY_*`, và tích hợp opt-in `@sentry/vite-plugin` (`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`) với `sourcemap: 'hidden'` + `filesToDeleteAfterUpload: ['dist/**/*.map']`.

---

## 4. Hướng Dẫn Bật Sentry Trên Production (Render & Vercel — 3 Phút)

1. Đăng ký/đăng nhập miễn phí tại [https://sentry.io](https://sentry.io).
2. Tạo **2 Project** trong Sentry:
   - Project 1: Platform **Node.js (Express)** → đặt tên `bchat-backend` → copy **DSN**.
   - Project 2: Platform **React** → đặt tên `bchat-frontend` → copy **DSN**.
3. **Cấu hình trên Render (Backend Service → Environment)**:
   - `SENTRY_DSN` = `<DSN của bchat-backend>`
   - `SENTRY_ENVIRONMENT` = `production`
   - `SENTRY_TRACES_SAMPLE_RATE` = `0.1`
   - Sau khi Render deploy lại, mở `https://<backend-cua-ban>.onrender.com/health/ready` và kiểm tra `"sentry": { "enabled": true }`.
4. **Cấu hình trên Vercel (Frontend Project → Settings → Environment Variables)**:
   - `VITE_SENTRY_DSN` = `<DSN của bchat-frontend>` (hoặc `REACT_APP_SENTRY_DSN`)
   - `VITE_SENTRY_ENVIRONMENT` = `production`
   - `VITE_SENTRY_TRACES_SAMPLE_RATE` = `0.1`
   - **(Tùy chọn — Bật Stack Trace TypeScript gốc qua Source Maps)**: vào **Sentry → Settings → Auth Tokens → Create New Token** (quyền `project:releases`, `org:read`), sau đó thêm 3 biến sau trên Vercel (chỉ dùng lúc build, KHÔNG lộ ra trình duyệt):
     - `SENTRY_AUTH_TOKEN` = `<Auth Token vừa tạo>`
     - `SENTRY_ORG` = `<slug organization trên URL Sentry>`
     - `SENTRY_PROJECT` = `<slug project frontend, ví dụ javascript-react>`
   - Khi có đủ 3 biến trên, `vite build` tự động sinh `hidden` source maps, đẩy lên Sentry và **xóa sạch toàn bộ `dist/**/*.map`** trước khi Vercel publish nên người dùng bên ngoài không thể tải source code gốc.
   - Redeploy Vercel để bundle mới nhận DSN / Source Maps.

---

## 5. Hướng Dẫn Tự Cài Cron Ping Chống Ngủ Render Free Trên Web (Không Cần Sửa Code)

Backend đã có sẵn 2 endpoint health check chuẩn:
- `GET https://<backend-cua-ban>.onrender.com/health` (nhẹ nhất, trả `200 OK`, không tốn query DB) — **khuyên dùng cho Cron Ping**.
- `GET https://<backend-cua-ban>.onrender.com/health/ready` (kiểm tra cả MongoDB + Redis + Sentry).

Cách tự cài miễn phí trong 2 phút:
1. Vào [https://cron-job.org](https://cron-job.org) (hoặc [https://uptimerobot.com](https://uptimerobot.com)) → tạo tài khoản miễn phí.
2. Bấm **Create Cronjob** (hoặc **Add New Monitor** → loại **HTTP(s)**):
   - **URL**: `https://<backend-cua-ban>.onrender.com/health`
   - **Method**: `GET`
   - **Schedule / Interval**: mỗi **10 phút** hoặc **14 phút** (Render Free ngủ sau 15 phút không có request).
   - **Timeout**: `30s` (phòng lúc server đang cold-start lần đầu).
3. Bật thông báo Email khi HTTP status khác `200` (tùy chọn) → bấm **Save**.
