# Execution Plans (`docs/plans/`)

Mọi task lớn (chạm từ 3 module trở lên hoặc thay đổi kiến trúc/schema) nên có 1 file kế hoạch ngắn theo chuẩn tên `YYYY-MM-DD-<feature-slug>.md` trước khi code.

## Template Kế Hoạch

```markdown
# Plan: <Tên tính năng / thay đổi>

- **Ngày**: YYYY-MM-DD
- **Trạng thái**: Draft | Approved | In Progress | Done
- **Phạm vi**: Backend / Frontend / Harness

## 1. Mục tiêu & Tiêu chí nghiệm thu
- [ ] Tiêu chí 1
- [ ] Tiêu chí 2

## 2. Ảnh hưởng kiến trúc (từ Graphify / Docs)
- Files dự kiến sửa: ...
- Schema / API contract thay đổi: ...

## 3. Kế hoạch kiểm chứng
- [ ] `npm run verify` pass
- [ ] Integration / E2E test bổ sung
- [ ] Cập nhật `docs/0X-*.md` và `docs/SUMMARY.md`
```
