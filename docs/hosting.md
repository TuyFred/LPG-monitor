# Hosting Guide

## Important: Vercel vs backend

| Part | Where to host |
|------|----------------|
| React dashboard | **Vercel** (static) |
| Node backend (MQTT + Socket.IO + history) | **Railway / Render / Fly.io** (always-on Node) |

Vercel cannot run this project's Socket.IO + MQTT backend reliably. Deploy the **dashboard** on Vercel and the **backend** elsewhere.

---

## A) Dashboard on Vercel

1. Import `TuyFred/LPG-monitor` in Vercel.
2. Set **Root Directory** to `dashboard`.
3. Framework: Vite (auto).
4. Add Environment Variables (Production):

| Name | Example |
|------|---------|
| `VITE_API_URL` | `https://your-backend.onrender.com` |
| `VITE_SOCKET_URL` | `https://your-backend.onrender.com` |

5. Redeploy (use latest `main`, not an old commit).
6. **Required:** without `VITE_API_URL`, login POSTs to the Vercel site and returns **405**.

Login will call `VITE_API_URL/api/auth/login`.

Example Vercel env:

```text
VITE_API_URL=https://lpg-monitor-api.onrender.com
VITE_SOCKET_URL=https://lpg-monitor-api.onrender.com
```

Then **Redeploy** so Vite embeds those values in the build.

---

## B) Backend on Render / Railway

1. Root or service directory: `backend` (or monorepo with start in backend).
2. Build (optional if only API):
   ```bash
   npm install
   ```
3. Start:
   ```bash
   npm start
   ```
4. Env vars:

```env
PORT=4000
CORS_ORIGIN=https://your-app.vercel.app
MQTT_URL=mqtts://YOUR_HIVEMQ_HOST:8883
MQTT_USERNAME=...
MQTT_PASSWORD=...
AUTH_EMAIL=lpg@system.com
AUTH_PASSWORD=Password123@!
AUTH_SECRET=long-random-secret
SERVE_DASHBOARD=false
DATABASE_PATH=./data/safety.json
```

`CORS_ORIGIN` must include your Vercel URL (or `*` for demos).

---

## C) One-server option (no Vercel)

Build dashboard, then let Express serve `dashboard/dist`:

```powershell
cd dashboard
npm install
npm run build

cd ..\backend
npm install
# SERVE_DASHBOARD=true
# CORS_ORIGIN=*
npm start
```

---

## Login

- Email: `lpg@system.com`
- Password: set via `AUTH_PASSWORD` on the backend
