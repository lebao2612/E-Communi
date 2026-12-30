# Document Chức Năng 10: Agent Harness & Quality Gates

> **Cập nhật**: 2026-12-30  
> **Mục tiêu**: Chuẩn hóa toàn bộ hệ thống kiểm chứng tự động, quy ước ngữ cảnh cho AI Agent, môi trường chạy cục bộ cô lập và CI/CD cho **E-Community (BChat)**.

---

## 1. Kiến trúc 6 Trụ Cột Harness

| Trụ cột | Thành phần đã triển khai | Đường dẫn |
| :--- | :--- | :--- |
| **1. Context & Navigation** | Bản đồ ngắn gọn `AGENTS.md`, ADRs, Runbooks, Plan templates, đưa `.agents/` vào Git, Graphify | `AGENTS.md`, `docs/adr/`, `docs/runbooks/`, `.agents/skills/` |
| **2. Mechanical Invariants** | Script kiểm tra syntax BE, layering Controller→Service, `trust proxy`, cấm `alert()`, đồng bộ Axios public auth routes, file-size budget, `.env.example` sync, Swagger sync | `scripts/harness/*.mjs` |
| **3. Lint & Format & Hooks** | ESLint 9 flat config (BE + FE), Prettier, Husky (`pre-commit`, `commit-msg`, `post-commit` giữ nguyên Graphify), `lint-staged` | `backend/eslint.config.js`, `frontend/eslint.config.js`, `.husky/`, `.prettierrc.json` |
| **4. Testing 3 Tầng** | BE Jest unit + `mongodb-memory-server` integration; FE Vitest + Testing Library; Playwright E2E smoke suite | `backend/tests/`, `frontend/vitest.config.ts`, `e2e/smoke.spec.ts` |
| **5. Runtime & Observability** | `docker-compose.yml` (MongoDB 7 + Redis 7), `backend/scripts/seed.js`, `GET /health/ready`, `pino` structured logger + `X-Request-Id`, `Dockerfile` Node 20 | `docker-compose.yml`, `backend/scripts/seed.js`, `backend/utils/logger.js`, `backend/middleware/requestContext.js` |
| **6. CI Pipeline** | GitHub Actions 3 job (`harness-invariants` → `backend-ci` + `frontend-ci`) | `.github/workflows/ci.yml` |

---

## 2. Lệnh Harness Chuẩn (Chạy từ Root)

```bash
npm run verify:fast          # Kiểm tra nhanh: BE syntax + arch + env + swagger + FE tsc
npm run verify               # Full gate: harness checks + ESLint (BE/FE) + Jest + Vitest + Vite build
npm run harness:check        # Chỉ chạy 4 mechanical harness checks
npm run lint                 # ESLint cho backend & frontend
npm run test:backend:unit    # Jest unit tests (mocked)
npm run test:backend:integration # Jest integration tests với MongoDB Memory Server thật
npm run test:frontend        # Vitest store, axios, component tests
npm run test:e2e             # Playwright E2E smoke tests
npm run db:seed              # Seed dữ liệu mẫu idempotent cho local/E2E
npm run db:reset             # Xóa sạch & seed lại DB local
```

---

## 3. Quy ước Tech Debt & Nâng cấp dần

- Các "God files" cũ (`Post.tsx`, `postService.js`, `Profile.tsx`, `WebRTCContext.tsx`, `authService.js`, `message.ts`, `Message.tsx`) được gắn trần kích thước (grandfathered ceiling) trong `scripts/harness/check-architecture.mjs` để chặn phình to thêm; mọi file mới bị giới hạn tối đa **600 dòng**.
- Các cảnh báo `@typescript-eslint/no-explicit-any` và React Compiler (`react-hooks/set-state-in-effect`) được giữ ở mức `warn` để theo dõi và refactor dần mà không làm gãy CI hiện tại.
