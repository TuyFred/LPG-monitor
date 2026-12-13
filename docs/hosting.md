# Local run (Node.js + Node-RED) — no Render

Everything runs on your PC:

- Node.js API + Socket.IO + MQTT
- Node-RED editor
- React dashboard
- Data saved locally in `backend/data/safety.json`

## Login (in code)

`backend/src/authCredentials.js`

- Email: `lpg@system.com`
- Password: `Password123@!`

## Start (Windows PowerShell)

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\start-local.ps1
```

Or manually:

```powershell
# Terminal 1 — backend + Node-RED
cd C:\Users\USER\lpg-detection\backend
copy .env.example .env
npm install
npm run dev

# Terminal 2 — dashboard (live UI)
cd C:\Users\USER\lpg-detection\dashboard
copy .env.example .env
npm install --script-shell "C:\Windows\System32\cmd.exe"
npm run dev
```

Open:

| App | URL |
|-----|-----|
| Dashboard | http://localhost:5173 |
| API | http://localhost:4000/api/health |
| Node-RED | http://localhost:4000/red |

## One process (optional)

Build dashboard then serve from Node:

```powershell
cd dashboard
npm run build
cd ..\backend
npm start
```

Open http://localhost:4000 (dashboard + API + Node-RED).

## Live data

1. Edit `firmware/.../config.h` Wi‑Fi + MQTT broker.
2. Flash ESP32.
3. Put same MQTT settings in `backend/.env`.
4. Dashboard updates live over Socket.IO; history saves to `backend/data/safety.json`.

## Node-RED

Open http://localhost:4000/red — flows are stored under `backend/node-red-data/`.
