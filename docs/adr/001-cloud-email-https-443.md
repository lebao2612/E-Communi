# ADR-001: Gửi Email OTP qua HTTPS Port 443 (Resend / Brevo)

- **Trạng thái**: Accepted
- **Ngày**: 2026-11-16
- **Phạm vi**: `backend/services/emailService.js`, Render Production

## Bối cảnh
Backend E-Community triển khai trên **Render Free Tier**. Nền tảng này chặn outbound SMTP trên các cổng 25, 465 và 587, khiến `nodemailer` kết nối Gmail SMTP bị timeout khi gửi OTP đăng ký / quên mật khẩu trên production.

## Quyết định
- Sử dụng **Resend REST API** (HTTPS port 443) làm kênh gửi email chính khi có `RESEND_API_KEY`.
- Sử dụng **Brevo REST API** (HTTPS port 443) làm kênh fallback khi có `BREVO_API_KEY`.
- Giữ `nodemailer` (Gmail App Password) chỉ làm fallback cho môi trường local development.

## Hệ quả
- **Tích cực**: Gửi OTP nhanh (< 1s), không bao giờ bị firewall Render chặn.
- **Ràng buộc**: Không được thay thế `emailService.js` về SMTP thuần; mọi thay đổi cần giữ đường dẫn HTTPS port 443 làm ưu tiên cao nhất.
