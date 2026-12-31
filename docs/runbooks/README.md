# Operational Runbooks

Tài liệu xử lý sự cố nhanh cho **E-Community (BChat)** ở cả môi trường local và production (Render + Vercel).

- [Local & Production Debug Runbook](local-and-production-debug.md): khởi chạy stack local bằng Docker Compose, seed DB, xử lý lỗi CORS/cookie, Socket.IO/Redis, và WebRTC TURN.
- [Ticket / Runbook Migration Prod → Dev (`OPS-DB-001`)](prod-to-dev-migration.md): đồng bộ một chiều (read-only trên Prod) từ `/ecommunity` sang `/ecommunity_dev` để dev đăng nhập local an toàn.
