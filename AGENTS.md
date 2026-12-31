# AGENTS.md — E-Community (BChat) Agent Harness

> Entry point for AI coding agents (Antigravity, Claude Code, Cursor, Copilot, Codex).
> Keep this file concise: treat it as a **map**, not an encyclopedia. Follow links for deep details.

## 1. Repository Map

| Path | Role |
| :--- | :--- |
| `backend/` | Express 5, Mongoose (MongoDB), Socket.IO (+ Redis Adapter), PeerJS, JWT — deployed on **Render** |
| `frontend/` | React 19, TypeScript, Vite, SCSS, Zustand (11 stores), Axios — deployed on **Vercel** |
| `scripts/harness/` | Mechanical verification scripts (architecture, env sync, file budgets, swagger sync) |
| `scripts/ci/` | Isolated in-memory fullstack runner (`start-e2e-memory-stack.mjs`) for Playwright CI |
| `e2e/` | Playwright end-to-end smoke & responsive 0px-overflow suite |
| `docs/` | Module specs (`01`–`12`), [SUMMARY.md](docs/SUMMARY.md), [ADR](docs/adr/README.md), [Runbooks](docs/runbooks/README.md), [Plans](docs/plans/README.md) |
| `.agents/skills/` | Reusable agent workflows (`bchat-project-workflow`, `graphify`, `verify-change`, `scaffold-feature`) |
| `graphify-out/` | Local codebase knowledge graph (`GRAPH_REPORT.md` + `graph.json`) — query before bulk file reads |

## 2. Standard Harness Commands (Run from Repo Root)

```bash
npm run verify:fast     # Quick feedback loop: BE syntax + arch invariants + env sync + FE tsc
npm run verify          # Full pre-handoff gate: lint + arch checks + BE tests + FE tests + FE build
npm run lint            # ESLint across backend & frontend
npm run format:check    # Prettier formatting check
npm run test:backend    # Jest unit + MongoDB-memory integration tests
npm run test:frontend   # Vitest store, axios, and component tests
npm run test:e2e        # Playwright smoke & responsive overflow tests
npm run e2e:backend     # Boot isolated mongodb-memory-server backend for E2E (zero Atlas writes)
npm run db:seed         # Seed deterministic local dev fixtures into /ecommunity_dev (blocks prod /ecommunity)
```

## 3. Non-Negotiable Architecture & Cloud Invariants

All invariants below are mechanically checked by `npm run harness:check`:

1. **Strict Backend Layering**: `routes/ -> middleware/ -> controllers/ (thin) -> services/ -> models/`. Never import `../models/*` directly inside `backend/controllers/`.
2. **Render Reverse Proxy**: `app.set('trust proxy', 1)` MUST remain in `backend/app.js` for `express-rate-limit` and secure cookies.
3. **No SMTP on Render Free**: Ports 465/587 are blocked. Production email MUST go over HTTPS 443 (`Resend` primary, `Brevo` fallback; Nodemailer local-only).
4. **Cross-Origin Refresh Cookies**: Refresh tokens live in `httpOnly`, `secure`, `sameSite: 'none'` cookies in production (`RENDER === 'true'`).
5. **Axios Auth Retry Exclusion**: Public auth routes (`/login`, `/register`, `/google-login`, `/verify-email`, etc.) in `backend/routes/userRoutes.js` MUST stay excluded from 401 refresh-token retry in `frontend/src/api/axios.ts`.
6. **UI Consistency**: Dark theme tokens (`#1A1A1A`, `#282828`, `#eab308` in `frontend/src/styles/_variables.scss`). Never use native `alert()`/`confirm()` in `frontend/src/`; use `toast` from `stores/toastStore.ts`.
7. **Environment Hygiene**: Every configurable `process.env.*` key MUST be documented in `backend/.env.example` or `frontend/.env.example`.
8. **Dev/Prod MongoDB Separation & Production Safety**: Local `backend/.env` MUST point to `/ecommunity_dev` (never production `/ecommunity`). `backend/scripts/seed.js` mechanically refuses to seed/reset `/ecommunity`. **NEVER** run ad-hoc write/delete scripts or write-enabled MCP commands against production `/ecommunity`. All automated DB tests and CI E2E MUST use `mongodb-memory-server`.

## 4. Mandatory Agent Protocol

1. **Navigate smart**: Read `graphify-out/GRAPH_REPORT.md` (and relevant `docs/0X-*.md`) before scanning raw source files.
2. **Plan before big edits**: For multi-module features, write an execution plan in `docs/plans/` and confirm with the developer.
3. **Verify before reporting done**: Always run `npm run verify` (see `.agents/skills/verify-change/SKILL.md`). Never claim success without green output.
4. **Keep docs synchronized**: Update the corresponding `docs/0X-*.md` and `docs/SUMMARY.md` after every feature or contract change.
5. **Git safety (from `RULES.md`)**:
   - **NEVER** run `git commit` or `git push` automatically.
   - **NEVER** install packages or delete files without developer approval.
   - Provide exact `git add` / `git commit` / `git push` commands in the final Vietnamese summary.
6. **Language**: Communicate with the developer in **Vietnamese**.
