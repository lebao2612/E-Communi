# Architecture Decision Records (ADRs)

Thư mục này lưu lại các quyết định kiến trúc quan trọng của **E-Community (BChat)** kèm bối cảnh và hệ quả, giúp cả developer lẫn AI agent hiểu *tại sao* hệ thống được thiết kế theo cách hiện tại và tránh đảo ngược nhầm các ràng buộc production.

## Danh mục ADR

| ID | Quyết định | Trạng thái |
| :--- | :--- | :--- |
| [ADR-001](001-cloud-email-https-443.md) | Gửi email OTP qua HTTPS Port 443 (Resend / Brevo) thay vì SMTP | Accepted |
| [ADR-002](002-dual-jwt-httponly-cookie.md) | Dual JWT + Refresh Token Rotation qua `httpOnly, SameSite=None` Cookie | Accepted |
| [ADR-003](003-composite-cursor-pagination.md) | Composite Cursor Pagination (`createdAt` + `_id`) cho News Feed | Accepted |

## Khi nào cần viết ADR mới?
Tạo file mới `NNN-short-slug.md` khi có thay đổi ảnh hưởng lớn tới: kiến trúc xác thực, schema cốt lõi, hạ tầng realtime/scale, chiến lược deploy, hoặc thư viện nền tảng.
