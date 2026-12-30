---
name: scaffold-feature
description: >-
  Step-by-step fullstack scaffolding blueprint for adding a new feature or API
  endpoint in E-Community (BChat) while preserving all harness invariants.
---

# Scaffold Fullstack Feature

Follow this order whenever adding a new domain feature or endpoint in E-Community.

## 1. Discovery & Design
1. Inspect `graphify-out/GRAPH_REPORT.md` to locate impacted hubs and communities.
2. Read the matching module doc in `docs/01`–`09` and `docs/adr/` if architectural trade-offs apply.
3. For tasks spanning >3 files, draft a concise plan in `docs/plans/YYYY-MM-DD-<slug>.md`.

## 2. Backend Layering (Strict Order)
1. **Model (`backend/models/`)**: Add fields + indexes (prefer compound indexes for sorted/cursor queries; never leak `password` or `refreshToken`).
2. **Validation (`backend/middleware/*Validation.js`)**: Validate params (`ensureObjectId`), body, and query bounds before entering controller.
3. **Service (`backend/services/`)**: Implement all business logic and Mongoose queries here. Throw errors via `createHttpError(message, statusCode)` from `backend/utils/errorHelpers.js`.
4. **Controller (`backend/controllers/`)**: Wrap handlers in `asyncHandler`; keep thin (extract inputs -> call service -> return JSON). Never import `../models/*`.
5. **Route (`backend/routes/`)**: Mount auth/admin/rateLimiter/validation middleware explicitly; register in `backend/app.js` if new domain.
6. **Tests (`backend/tests/`)**:
   - Add mocked unit/validation cases in `backend/tests/*.test.js`
   - Add real Mongoose behavior cases in `backend/tests/integration/*.integration.test.js`
7. **Swagger**: Run `npm --prefix backend run swagger:generate`.

## 3. Frontend Layering
1. **Types (`frontend/src/types/`)**: Define strict TypeScript interfaces (no `any`).
2. **Store (`frontend/src/stores/`)**: Add domain state/actions in the appropriate Zustand store.
3. **UI (`frontend/src/components/` or `pages/`)**:
   - Use brand tokens (`#1A1A1A`, `#282828`, `#eab308`) from `frontend/src/styles/_variables.scss`.
   - Use `toast` (`stores/toastStore.ts`), never `alert()`/`confirm()`.
   - Keep components modular (< 500 lines per file).
4. **Tests (`frontend/src/**/__tests__/`)**: Add Vitest coverage for store state transitions and critical UI states.

## 4. Docs & Verification
1. Update `docs/0X-<module>.md` and `docs/SUMMARY.md`.
2. Execute `npm run verify` until 100% green.
