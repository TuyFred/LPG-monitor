# LPG Monitor

Local IoT gas leakage / fire prevention system: **ESP32 + MQTT + Node.js + Node-RED + React**.

> Demo servo only — never a live LPG regulator. MQ values are relative ADC indicators.

## What runs on your PC

| Piece | Role |
|-------|------|
| Node.js backend | Live API, Socket.IO, MQTT, saves data |
| Node-RED | Flows editor at `/red` |
| React dashboard | Live UI |
| ESP32 | Local safety + sensors |

**No Render / cloud host required** for normal use.

## Login (saved in code)

`backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

## Quick start (Windows)

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\start-local.ps1
```

Or:

```powershell
# Terminal 1
cd backend
copy .env.example .env
npm install
npm run dev

# Terminal 2
cd dashboard
copy .env.example .env
npm install --script-shell "C:\Windows\System32\cmd.exe"
npm run dev
```

| Open | URL |
|------|-----|
| Dashboard | http://localhost:5173 |
| Node-RED | http://localhost:4000/red |
| Health | http://localhost:4000/api/health |

## Data saved locally

All history → `backend/data/safety.json` (+ `.bak` backup)

## ESP32

Open folder `firmware/esp32-gas-safety/` in Arduino IDE (includes `config.h`). Edit Wi‑Fi/MQTT, then upload.

## Docs

See `docs/` for wiring, MQTT, install, testing, and local hosting.
