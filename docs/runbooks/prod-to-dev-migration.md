# Ticket / Runbook: Migration Dữ Liệu Một Chiều Prod (`ecommunity`) → Dev (`ecommunity_dev`)

- **Ticket ID**: `OPS-DB-001`
- **Mục tiêu**: Đồng bộ bản sao dữ liệu từ database Production (`/ecommunity`) sang database Local Dev (`/ecommunity_dev`) để lập trình viên đăng nhập được bằng tài khoản thật ở môi trường local mà **tuyệt đối không chạm/ghi/xóa dữ liệu Production**.
- **Script thực thi**: [backend/scripts/clone-prod-to-dev.js](file:///d:/Project/E-Community/backend/scripts/clone-prod-to-dev.js)

---

## 1. Quy Tắc An Toàn Bắt Buộc (Safety Guards)

Script được bảo vệ cơ học ở tầng mã nguồn:
1. **Production chỉ đọc (Strictly Read-Only)**: Chỉ chạy `listCollections`, `find({}).toArray()` và `indexes()` trên `sourceDb` (`ecommunity`) — không có bất kỳ lệnh ghi/xóa/drop nào.
2. **Khóa đích ghi (Target Guard)**: Từ chối chạy ngay (`exit 1`) nếu `targetDb` là `ecommunity`, `admin`, `local`, `config`, trùng với `sourceDb`, hoặc không có hậu tố `_dev` / `_test` / `_local` / `_staging`.
3. **Cô lập phiên đăng nhập & OTP**:
   - Bỏ qua hoàn toàn collection tạm `otps`.
   - Xóa rỗng mảng `refreshTokens: []` trên bản sao `users` ở `ecommunity_dev` để phiên đăng nhập local không ảnh hưởng đến phiên thật trên Production (email, username, mật khẩu hash, bài viết, tin nhắn, bạn bè giữ nguyên 100%).
4. **Đồng bộ đầy đủ Index**: Tự động sao chép lại toàn bộ Compound Index & TTL Index (ví dụ `stories.expiresAt`) sang `ecommunity_dev`.

---

## 2. Quy Trình Thực Hiện

### Bước 1: Kiểm tra trước bằng Dry-Run (không ghi gì vào DB)
```bash
npm run db:clone-prod-to-dev:dry
```

### Bước 2: Chạy migration thực tế sang `ecommunity_dev`
```bash
npm run db:clone-prod-to-dev
```

*(Tùy chọn: thêm `-- --keep` nếu muốn upsert giữ nguyên các bản ghi mới bạn đã tạo thêm ở `ecommunity_dev`.)*

### Bước 3: Kiểm tra sau khi migration
1. Khởi chạy Backend local (`cd backend && npm run dev`) — xác nhận kết nối tới `/ecommunity_dev`.
2. Mở Frontend local (`http://localhost:3000`) và đăng nhập bằng đúng email/mật khẩu tài khoản Production của bạn.
3. Kiểm tra trang chủ, hồ sơ cá nhân, tin nhắn và thông báo hiển thị đầy đủ bản sao dữ liệu.
