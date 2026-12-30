---
name: bchat-project-workflow
description: >-
  Project-specific conventions, architecture constraints, UI design tokens,
  cloud deployment rules (Render + Vercel), and documentation workflow for
  E-Community (BChat). Use whenever implementing features, fixing bugs, or
  updating docs in this repository.
---

# E-Community (BChat) Project Workflow

## 1. Tech Stack & Conventions

- **Frontend (`frontend/`):** React 19, TypeScript, Vite, SCSS, Zustand (domain stores), Socket.IO Client, PeerJS — deployed on **Vercel** (`https://ecommunity-frontend.vercel.app`).
  - **Brand Dark Theme tokens:** Main `#1A1A1A`, Card `#282828`, Accent Gold `#eab308` (see `frontend/src/styles/_variables.scss`).
  - **UI/UX:** Follow the global `ui-ux-pro-max` skill when designing or refining screens/components.
  - **Diagrams:** Use the global `archify` skill when creating interactive architecture/sequence/workflow diagrams.
- **Backend (`backend/`):** Node.js, Express 5, MongoDB/Mongoose, Socket.IO, PeerJS server, JWT — deployed on **Render** (`Ecommunity-Backend`).
  - Layering: `routes/` -> `middleware/` -> `controllers/` (thin) -> `services/` (business logic) -> `models/`.

## 2. Cloud Production Constraints (Render + Vercel)

- **No SMTP on Render Free Tier:** Ports 465/587 are blocked. Always send email via HTTPS port 443 (`Resend` API primary, `Brevo` fallback, Nodemailer local-only).
- **Reverse Proxy:** `app.set('trust proxy', 1)` must remain enabled in `backend/app.js` for `express-rate-limit` and secure cookies.
- **Cross-Origin Cookies:** Refresh tokens use `httpOnly`, `secure`, `sameSite: 'none'` in production (`process.env.RENDER === 'true'`).
- **Vercel Public Env Vars:** Variables prefixed with `REACT_APP_` or `VITE_` must use Visibility `Config` (not `Secret`).
- **Axios Auth Routes:** Exclude public auth endpoints (`/login`, `/register`, `/google-login`, `/verify-email`, etc.) from automatic 401 refresh-token retry in `frontend/src/api/axios.ts`.

## 3. Mandatory Verification & Git Rules (from `RULES.md`)

1. **Backend syntax check:** Run `node -c <modified-files>` before finishing.
2. **Frontend build check:** Run `npm --prefix frontend run build` (`tsc && vite build`) before finishing.
3. **Documentation:** Update the relevant module doc in `docs/` and `docs/SUMMARY.md` after completing each feature task.
4. **Git discipline:**
   - **NEVER** run `git commit` or `git push` automatically — the developer reviews and pushes changes manually.
   - Provide the exact `git add` / `git commit` / `git push` commands in the final summary.
5. **Communication:** Respond in Vietnamese.
