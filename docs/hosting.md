# Hosting: Vercel UI + Render (or local) Node.js — no database

Live MQTT / Socket.IO need a **always-on Node.js** process.  
**No Postgres / MySQL** — history is `backend/data/safety.json`.

```
ESP32 ──MQTT──► Node.js (Render or PC) ──Socket.IO──► Dashboard (Vercel)
                      │
                      └── JSON file store (no DB addon)
```

## Login

`backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

---

## Option A — Render API (no database) + Vercel UI

### 1. Create Web Service on Render

1. [render.com](https://render.com) → **New** → **Blueprint** (uses `render.yaml`)  
   or **Web Service** from `TuyFred/LPG-monitor`.
2. Settings if manual:
   - **Root Directory:** `backend`
   - **Build:** `npm install`
   - **Start:** `npm start`
   - **Health check:** `/api/health`
3. **Do not** add a PostgreSQL / Redis database.
4. Environment variables:

| Key | Value |
|-----|--------|
| `MQTT_URL` | `mqtts://….hivemq.cloud:8883` |
| `MQTT_USERNAME` | your MQTT user |
| `MQTT_PASSWORD` | your MQTT password |
| `MQTT_CLIENT_ID` | `lpg-backend-render` |
| `CORS_ORIGIN` | `*` or `https://your-app.vercel.app` |
| `DATABASE_PATH` | `./data/safety.json` |
| `SERVE_DASHBOARD` | `false` |

5. Deploy → copy URL like `https://lpg-monitor-api.onrender.com`

### 2. Point Vercel dashboard at Render

In Vercel → Environment Variables:

| Name | Value |
|------|--------|
| `VITE_API_URL` | `https://lpg-monitor-api.onrender.com` |
| `VITE_SOCKET_URL` | same |

Redeploy Vercel. Or leave empty and paste the Render URL on the login **Live backend URL** field.

### Free tier notes

- No database required — **works**.
- Disk is **ephemeral**: history in `safety.json` can reset after redeploy/restart.
- Service may **sleep** when idle; first request can be slow, then MQTT reconnects.

---

## Option B — Local Node.js + tunnel (no Render)

```powershell
.\scripts\start-local.ps1
.\scripts\expose-backend.ps1
```

Paste the tunnel URL into Vercel login.

---

## Local only (no cloud)

```powershell
.\scripts\start-local.ps1
```

| App | URL |
|-----|-----|
| Dashboard | http://localhost:5173 |
| Node-RED | http://localhost:4000/red |
| Data | `backend/data/safety.json` |

---

## Checklist (Vercel + Render live)

- [ ] Render Web Service up (`/api/health` → `{"ok":true}`)
- [ ] Same MQTT broker as ESP32
- [ ] Vercel `VITE_API_URL` = Render URL (or typed on login)
- [ ] Login works; Overview shows live sensors
