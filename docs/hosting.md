# Hosting: local Node.js + Vercel dashboard (live data)

Vercel hosts the **React dashboard only**.  
Live MQTT / Socket.IO / saved history need the **Node.js + Node-RED** process (cannot run on Vercel serverless).

```
ESP32 ──MQTT──► Node.js (:4000) ──Socket.IO──► Dashboard
                     │                            │
                     │                    Vercel (static UI)
                     └── saves → backend/data/safety.json
```

## Login

`backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

---

## 1. Run Node.js locally (live + save)

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\start-local.ps1
```

Or backend only:

```powershell
cd backend
copy .env.example .env
# Edit MQTT_* and CORS_ORIGIN
npm install
npm run dev
```

Data file: `backend/data/safety.json`

Node-RED: http://localhost:4000/red

---

## 2. Deploy dashboard on Vercel

1. Push repo to GitHub (`TuyFred/LPG-monitor`).
2. [vercel.com](https://vercel.com) → **Add New Project** → import that repo.
3. Framework: Vite (auto). Root can be repo root (uses root `vercel.json`) **or** set Root Directory to `dashboard`.
4. Optional env (Production):

| Name | Value |
|------|--------|
| `VITE_API_URL` | `https://your-tunnel-url` |
| `VITE_SOCKET_URL` | same as above |

5. Deploy. Open the `*.vercel.app` URL.

If env vars are empty, the login page asks for **Live backend URL**.

---

## 3. Live data from Vercel → your PC

Keep Node.js running, then expose port 4000:

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\expose-backend.ps1
```

Uses **cloudflared** (preferred) or **ngrok**. Copy the `https://…` URL.

1. On the Vercel login form, paste that URL as **Live backend URL**.
2. Sign in with the credentials above.
3. Charts / alarms update live; history still saves on the PC.

### Backend CORS

In `backend/.env` (restart after change):

```env
CORS_ORIGIN=http://localhost:5173,https://*.vercel.app
```

Or for a quick demo:

```env
CORS_ORIGIN=*
```

---

## Checklist (live on Vercel)

- [ ] `npm run dev` in `backend` (MQTT connected)
- [ ] ESP32 publishing to same broker
- [ ] Tunnel running (`expose-backend.ps1`)
- [ ] Vercel site open; Backend URL = tunnel HTTPS
- [ ] Login works; Overview shows live sensors

---

## Local-only (no Vercel)

```powershell
.\scripts\start-local.ps1
```

Dashboard: http://localhost:5173  
No Backend URL field needed.
