# LPG Monitor

IoT gas leakage / fire prevention: **ESP32 + MQTT + Node.js + Node-RED + React**.

> Demo servo only — never a live LPG regulator. MQ values are relative ADC indicators.

## Architecture

| Piece | Where | Role |
|-------|--------|------|
| Node.js + Node-RED | Your PC | Live API, Socket.IO, MQTT, **saves data** |
| React dashboard | Local **or Vercel** | Live UI |
| ESP32 | Device | Local safety + sensors |

Vercel hosts the **UI only**. Live data needs Node.js reachable from the browser (local, or via Cloudflare Tunnel).

## Login (in code)

`backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

## Quick start (local)

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\start-local.ps1
```

| Open | URL |
|------|-----|
| Dashboard | http://localhost:5173 |
| Node-RED | http://localhost:4000/red |
| Health | http://localhost:4000/api/health |

History → `backend/data/safety.json`

## Deploy UI on Vercel + live data

1. Import `TuyFred/LPG-monitor` on Vercel (root `vercel.json` builds `dashboard`).
2. Keep backend running: `cd backend; npm run dev`
3. Expose it: `.\scripts\expose-backend.ps1` (needs `cloudflared` or `ngrok`)
4. On the Vercel login page, paste the tunnel **https://** URL as **Live backend URL**
5. Sign in — charts update live; data still saves on your PC

Full steps: [`docs/hosting.md`](docs/hosting.md)

## ESP32

Open folder `firmware/esp32-gas-safety/` in Arduino IDE (includes `config.h`). Edit Wi‑Fi/MQTT, then upload.

## Docs

See `docs/` for wiring, MQTT, install, testing, and hosting.
