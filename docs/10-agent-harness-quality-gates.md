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

## 3. Quy ước Kiến Trúc & Chất Lượng Đã Siết Chặt (Nhóm 1 Hoàn Thành)

- **File-size budget cứng (≤ 600 dòng/file, 0 ngoại lệ)**: Toàn bộ 7 God-files cũ đã được tách thành các module/component độc lập:
  - Backend: `backend/services/post/` (`postHelpers`, `postFeedService`, `postCrudService`, `postInteractionService`) + facade `postService.js`; `backend/services/auth/` (`authSessionService`, `authPasswordService`, `authOAuthService`, `authVerificationService`) + facade `authService.js`.
  - Frontend: `components/Post/` (`PostHeader`, `PostMediaGallery`, `PostPollCard`, `EmbeddedOriginalPost`, `PostActionsBar`, `PostCommentSection`, `CommentThread`, `PostModals`, `usePostComments`), `pages/ProfilePage/components/` (`ProfileHeader`, `ProfileContentTabs`, `FollowListModal`, `profileMeta`), `contexts/webrtc/` (`webrtcHelpers`, `usePeerSession`), `pages/MessagePage/components/` (`MessageBubble`, `ChatComposer`, `messageHelpers`) & `scripts/message/` (`usePendingChatFiles`, `useVoiceRecorder`).
- **TypeScript Strict (`no-explicit-any: error`)**: Đã dọn sạch 100% `any` (73 → 0) nhờ helper `frontend/src/utils/errorUtils.ts` và ép rule `@typescript-eslint/no-explicit-any` ở mức `error`.
- **Database Indexing & Observability**: Đã thêm compound index `{ user1: 1, user2: 1, _id: -1 }` và `{ user2: 1, isRead: 1, user1: 1 }` cho `Message`, đồng thời chuyển toàn bộ runtime `console.*` của Backend sang `pino` structured logger (`backend/utils/logger.js`).
- **Độ phủ kiểm thử mở rộng**: Backend Jest unit + multi-domain MongoDB Memory Server integration tests (`message`, `comment`, `notification`, `search`, `report`, `post`, `follow`, `/health/ready`); Frontend Vitest cho `authStore`, `toastStore`, `feedStore`, `messageStore`, `notificationStore`, `axios`, `NotFoundState`, `PostPollCard`.
