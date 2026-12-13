# Hosting Guide — one Node.js + Node-RED server

This project is **one backend** (Express + Socket.IO + MQTT + Node-RED) that also serves the React dashboard. You do **not** need a second API host if you deploy this Node app.

## Login (saved in code)

File: `backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

## Local run

```powershell
cd dashboard
npm install
npm run build

cd ..\backend
npm install
npm start
```

Open:

- App: http://localhost:4000
- Node-RED: http://localhost:4000/red
- API health: http://localhost:4000/api/health

## Data saved on disk

All history is written to:

- `backend/data/safety.json`
- Backup: `backend/data/safety.json.bak`

Alarms and commands flush immediately. Sensors batch-save; a 5s safety flush and exit flush keep data durable.

## Deploy on Render (recommended single host)

1. New Web Service from `TuyFred/LPG-monitor`
2. Use `render.yaml` or:
   - **Build:** `cd dashboard && npm install && npm run build && cd ../backend && npm install`
   - **Start:** `cd backend && npm start`
3. Env (optional MQTT):
   - `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD`
   - `SERVE_DASHBOARD=true`
   - `CORS_ORIGIN=*`

Railway / Fly.io: same build + start commands.

## Vercel note

Vercel is static-only. Prefer **Render/Railway** for this full Node + Node-RED app. If you keep a Vercel frontend, set `VITE_API_URL` to your Render URL — but one Render service is simpler.
