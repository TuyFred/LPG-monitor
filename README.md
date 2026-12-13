# LPG Monitor

IoT gas leakage / fire prevention: **ESP32 + MQTT + Node.js + Node-RED + React**.

> Demo servo only — never a live LPG regulator. MQ values are relative ADC indicators.

## Architecture

| Piece | Where | Role |
|-------|--------|------|
| Node.js + Node-RED | PC **or Render** | Live API, Socket.IO, MQTT, saves JSON (**no DB**) |
| React dashboard | Local **or Vercel** | Live UI |
| ESP32 | Device | Local safety + sensors |

**No database required** — history is `backend/data/safety.json`.  
Vercel = UI; Render (or your PC) = live Node.js API.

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

## Deploy (Vercel UI + Render API, no database)

1. **Render** → Web Service, root `backend` (see `render.yaml`). Set MQTT env vars. No Postgres.
2. **Vercel** → deploy dashboard; set `VITE_API_URL` = `https://your-service.onrender.com`
3. Login on Vercel — live data comes from Render over Socket.IO

Or run Node.js on your PC + tunnel: `.\scripts\expose-backend.ps1`

Full steps: [`docs/hosting.md`](docs/hosting.md)

## ESP32

Open folder `firmware/esp32-gas-safety/` in Arduino IDE (includes `config.h`). Edit Wi‑Fi/MQTT, then upload.

## Docs

See `docs/` for wiring, MQTT, install, testing, and hosting.
