# Deploying Stilldesk

Stilldesk runs as a single Node.js (v22+) + Express server serving the built React/Vite PWA, per-user authenticated sync API, live SSE stream, and MCP endpoint.

- **Guest Mode** works immediately with zero backend setup (saved in the browser's `localStorage` and cached offline by the service worker).
- **Multi-user accounts, cloud sync, and personal MCP tokens** automatically use **PostgreSQL** whenever `DATABASE_URL` is set. Tables and indexes (`users`, `sessions`, `mcp_tokens`, `desks`) are created automatically on startup — no manual SQL migration step required.

> Note: When `DATABASE_URL` is not set, Stilldesk falls back to `data/stilldesk-db.json` with a startup warning. Always configure `DATABASE_URL` for public multi-user deployments so data persists across restarts, redeploys, and multiple instances.

---

## 1. Create a Free PostgreSQL Database

Choose any free-tier Postgres provider:

- **Neon** (recommended): Create a free project, copy the pooled connection string (`postgresql://...?sslmode=require`).
- **Supabase**: Create a free project, go to *Connect → Transaction / Session pooler*, copy the connection string.
- **Railway**: Add a PostgreSQL service and copy `DATABASE_URL`.

No SQL setup is needed — Stilldesk initializes its schema automatically on first boot.

---

## 2. Deploy the App

### Option A: Render (Free / Low-Cost)
1. Push this repo to GitHub and create a **Web Service** on Render.
2. Runtime: **Node** (ensure Node 22+; set `NODE_VERSION=22` if needed).
3. Build command: `npm install && npm run build`
4. Start command: `node server.ts`
5. Health check path: `/api/health`
6. Add the environment variables from section 3 below.

### Option B: Google Cloud Run
1. Deploy from source or container using Node 22+.
2. Build: `npm install && npm run build`
3. Start: `node server.ts` (listens on `0.0.0.0:$PORT`, default `3000`).
4. Configure the readiness/liveness probe to `GET /api/health`.
5. Set the environment variables from section 3 (store `DATABASE_URL` and any optional tokens as secrets).

### Option C: Vercel
Vercel is primarily built for serverless functions and short-lived responses, so long-lived **SSE streams (`/api/events`)** and **MCP streaming (`/mcp`)** work best on a persistent Node host like **Render**, **Cloud Run**, or **Railway**. If hosting the frontend statically on Vercel, Guest Mode works out of the box; point `/api/*` and `/mcp` to your persistent Node backend.

---

## 3. Production Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production` to serve `dist/` and enforce `Secure` + `SameSite=Lax` cookies. |
| `DATABASE_URL` | Yes (multi-user) | PostgreSQL connection string (SSL enabled automatically for remote hosts). |
| `APP_URL` | Yes | Your public HTTPS URL (e.g., `https://stilldesk.app`). |
| `MCP_AUTH_TOKEN` | No | Optional owner-scope Bearer token for `/mcp`. Unauthenticated `/mcp` requests are always rejected with `401`. |
| `COOKIE_SAMESITE` | No | Defaults to `lax` in production. Only set `none` if embedding cross-origin in an HTTPS iframe. |
| `PGSSLMODE` | No | Set `disable` only for local non-SSL Postgres containers. |
| `SESSION_SECRET` | No | Reserved high-entropy secret for future signed-token extensions. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | No | Optional placeholders for future direct Google OAuth setup. |

---

## 4. Verify After Deployment

1. Open `https://<your-domain>/api/health` and confirm HTTP `200` with `"status": "ok"` and `"backend": "postgres"`.
2. Open the app, verify Guest Mode loads and installs as a PWA.
3. Create two test accounts and confirm each user sees only their own tasks, notes, sessions, and personal MCP token.
4. Log out and verify the UI resets cleanly to Guest Mode with no lingering account data.
5. Confirm `POST /mcp` without a Bearer token returns HTTP `401`.
