# Deploying Stilldesk

Stilldesk runs on **Vercel**, **Render**, **Google Cloud Run**, or any Node.js 22+ host.

- **Guest Mode** works immediately with zero backend setup (saved in the browser's `localStorage` and cached offline by the service worker).
- **Multi-user accounts, cloud sync, and personal MCP tokens** automatically use **PostgreSQL** whenever `DATABASE_URL` is set. Tables and indexes (`users`, `sessions`, `mcp_tokens`, `desks`) are created automatically on startup — no manual SQL migration step required.

> Note: When `DATABASE_URL` is not set, Stilldesk falls back to a local JSON file (`data/stilldesk-db.json`, or `/tmp/stilldesk-data` on Vercel) with a startup warning. Always configure `DATABASE_URL` for public multi-user deployments so data persists across restarts, redeploys, and serverless invocations.

---

## 1. Create a Free PostgreSQL Database

Choose any free-tier Postgres provider:

- **Neon** (recommended for Vercel): Create a free project and copy the pooled connection string (`postgresql://...?sslmode=require`).
- **Supabase**: Create a free project, go to *Connect → Transaction / Session pooler*, and copy the connection string.
  - Stilldesk automatically handles providers whose pooler presents a custom/self-signed intermediate CA chain, or you can set `PG_CA_CERT` to the provider's CA certificate for strict verification.
- **Railway**: Add a PostgreSQL service and copy `DATABASE_URL`.

No SQL setup is needed — Stilldesk initializes its schema automatically on first boot.

---

## 2. Deploy to Vercel (Recommended Free Option)

Stilldesk includes `vercel.json` and a serverless API handler (`api/index.ts`) sharing the exact same Express app as `server.ts`.

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Vercel automatically detects `vercel.json`:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Serverless API:** `api/index.ts` handles `/api/*`, `/mcp`, and `/.well-known/mcp.json`
4. In **Project Settings → Environment Variables**, add:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = your Neon / Supabase / Railway connection string
   - `APP_URL` = your Vercel URL (e.g., `https://stilldesk.vercel.app`)
   - *(Optional)* `MCP_AUTH_TOKEN` = strong secret if you want an owner-scope fallback Bearer token for `/mcp`
   - *(Optional)* `PG_CA_CERT` = provider PEM CA certificate if strict verification requires it
5. Click **Deploy**.

> **Note on live SSE streams on Vercel:** Serverless functions have a 30s max duration (`maxDuration: 30`). Standard REST sync (`/api/desk`), auth, and `POST /mcp` work immediately; the live `EventSource` stream (`/api/events`) automatically reconnects in the browser. For indefinitely open SSE streams, deploy `server.ts` on Render or Cloud Run instead.

---

## 3. Alternative Hosts (Render / Google Cloud Run)

### Render
1. Create a **Web Service** from your GitHub repo.
2. Runtime: **Node** (Node 22+; set `NODE_VERSION=22` if needed).
3. Build command: `npm install && npm run build`
4. Start command: `node server.ts`
5. Health check path: `/api/health`
6. Add the environment variables from section 4 below.

### Google Cloud Run
1. Deploy from source or container using Node 22+.
2. Build: `npm install && npm run build`
3. Start: `node server.ts` (listens on `0.0.0.0:$PORT`, default `3000`).
4. Configure the readiness/liveness probe to `GET /api/health`.
5. Set the environment variables from section 4 (store `DATABASE_URL` and any optional tokens as secrets).

---

## 4. Production Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production` to serve `dist/` and enforce `Secure` + `SameSite=Lax` cookies. |
| `DATABASE_URL` | Yes (multi-user) | PostgreSQL connection string (SSL enabled automatically for remote hosts). |
| `APP_URL` | Yes | Your public HTTPS URL (e.g., `https://stilldesk.vercel.app`). |
| `MCP_AUTH_TOKEN` | No | Optional owner-scope Bearer token for `/mcp`. Unauthenticated `/mcp` requests are always rejected with `401`. |
| `PG_CA_CERT` | No | Optional PEM CA certificate for strict TLS pinning on managed Postgres providers. |
| `PG_SSL_REJECT_UNAUTHORIZED` | No | Set `true` to strictly reject unverified chains, or `false` to explicitly bypass chain validation over encrypted TLS. |
| `COOKIE_SAMESITE` | No | Defaults to `lax` in production. Only set `none` if embedding cross-origin in an HTTPS iframe. |
| `PGSSLMODE` | No | Set `disable` only for local non-SSL Postgres containers. |
| `SESSION_SECRET` | No | Reserved high-entropy secret for future signed-token extensions. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | No | Optional placeholders for future direct Google OAuth setup. |

---

## 5. Verify After Deployment

1. Open `https://<your-domain>/api/health` and confirm HTTP `200` with `"status": "ok"` and `"backend": "postgres"`.
2. Open the app and verify Guest Mode loads and installs as a PWA.
3. Create two test accounts and confirm each user sees only their own tasks, notes, sessions, and personal MCP token.
4. Log out and verify the UI resets cleanly to Guest Mode with no lingering account data.
5. Confirm `POST /mcp` without a Bearer token returns HTTP `401`.
