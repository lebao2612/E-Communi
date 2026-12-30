# Local & Production Debug Runbook

## 1. Khởi chạy môi trường Local cô lập (1 lệnh)

```bash
# 1. Bật MongoDB 7 + Redis 7 cục bộ
docker compose up -d

# 2. Seed dữ liệu mẫu (admin + users + posts + comments)
npm run db:seed

# 3. Chạy Backend (port 5000) & Frontend (port 3000) ở 2 terminal
npm --prefix backend run dev
npm --prefix frontend run dev
```

Kiểm tra trạng thái sẵn sàng của backend:
- Liveness: `GET http://localhost:5000/health` → `200 OK`
- Readiness (MongoDB + Redis): `GET http://localhost:5000/health/ready` → JSON `{ status: "ready", checks: { mongodb, redis } }`

## 2. Xử lý lỗi thường gặp

### A. Vòng lặp 401 hoặc mất đăng nhập khi reload trên Production
1. Kiểm tra `app.set('trust proxy', 1)` trong `backend/app.js`.
2. Kiểm tra biến môi trường `RENDER=true` và `FE_URL=https://ecommunity-frontend.vercel.app` trên Render.
3. Kiểm tra endpoint auth mới có nằm trong danh sách `isAuthRoute` của `frontend/src/api/axios.ts` hay chưa (chạy `npm run harness:check`).

### B. Email OTP timeout trên Render
- Render Free chặn SMTP (465/587). Đảm bảo đã cấu hình `RESEND_API_KEY` (hoặc `BREVO_API_KEY`) trên Render dashboard.

### C. Socket.IO / Redis Adapter
- Nếu không đặt `REDIS_URL`, backend tự fallback sang in-memory adapter (an toàn cho local & single-instance).
- Khi chạy nhiều instance, kiểm tra `/health/ready` xem `checks.redis.mode === "redis"`.

### D. WebRTC Call không kết nối qua 4G / NAT chặt
- Kiểm tra `TWILIO_ACCOUNT_SID` và `TWILIO_AUTH_TOKEN` trên Backend để endpoint `/api/webrtc/ice-servers` trả về TURN servers thay vì chỉ STUN mặc định.
