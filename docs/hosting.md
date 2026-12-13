# Hosting Guide

## Production build (one server)

```powershell
cd dashboard
# Same-origin API/socket when backend serves the UI
@"
VITE_API_URL=
VITE_SOCKET_URL=
"@ | Set-Content .env.production

npm install
npm run build

cd ..\backend
Copy-Item .env.example .env
# Edit MQTT + set:
# CORS_ORIGIN=*
# SERVE_DASHBOARD=true
# PORT=4000  (or host PORT)

npm install
npm start
```

Open `http://YOUR_HOST:PORT/` — API at `/api/*`, Socket.IO on same origin.

History is saved to `backend/data/safety.json` (alarms/commands flush immediately).

## Render / Railway / Fly.io

1. Set root or start command to backend `npm start`.
2. Build command example:
   ```text
   cd dashboard && npm install && npm run build && cd ../backend && npm install
   ```
3. Env vars: `PORT`, `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `CORS_ORIGIN=*`, `SERVE_DASHBOARD=true`.

## GitHub Pages note

GitHub Pages is static-only. Host the **backend** on a Node host; point the dashboard env to that API, or serve both from the Node app as above.
