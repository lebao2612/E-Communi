---
name: verify-change
description: >-
  Mandatory verification harness checklist for E-Community (BChat). Run before
  declaring any feature, bugfix, or refactor complete.
---

# Verify Change Harness

Run this verification workflow from the repository root (`d:\Project\E-Community`) before finishing any coding task.

## 1. Fast Loop (During Implementation)

```bash
npm run verify:fast
```

This checks:
- Backend JS syntax (`node -c`)
- Architectural invariants (`scripts/harness/check-architecture.mjs`)
- `.env.example` synchronization (`scripts/harness/check-env-sync.mjs`)
- Frontend TypeScript typecheck (`tsc --noEmit`)

## 2. Full Verification Gate (Before Final Reply)

```bash
npm run verify
```

This runs:
1. Architectural invariants + env sync + file-size budget warnings
2. ESLint on both `backend/` and `frontend/`
3. Backend Jest suite (unit + `mongodb-memory-server` integration tests)
4. Frontend Vitest suite
5. Frontend production build (`tsc && vite build`)

## 3. Optional Deep Checks (When Relevant)

- **API routes changed:** Run `npm --prefix backend run swagger:generate` and verify `npm run harness:swagger`.
- **UI / critical user flow changed:** Start local stack (`docker compose up -d` + BE + FE) and run `npm run test:e2e`.
- **Graphify freshness:** If multiple modules changed, remind or run `graphify update .` (note: git `post-commit` hook also updates it automatically on commit).

## 4. Handoff Rules

- Update relevant `docs/0X-*.md` and `docs/SUMMARY.md`.
- Do **NOT** run `git commit` or `git push`.
- Report verification results clearly and include suggested `git add` / `git commit` / `git push` commands in Vietnamese.
