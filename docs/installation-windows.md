# Installation Commands (Windows 11 PowerShell)

Follow these stages in order. Each stage is explained for beginners.

## Stage 0 — Prerequisites

1. Install **Node.js 18+** from https://nodejs.org (LTS).
2. Install **Arduino IDE 2.x** from https://www.arduino.cc/en/software.
3. Install **Git** (optional) from https://git-scm.com.
4. Open **PowerShell**.

Verify Node:

```powershell
node -v
npm -v
```

## Stage 1 — Project folder

```powershell
cd C:\Users\USER\lpg-detection
```

## Stage 2 — MQTT broker credentials

### HiveMQ Cloud (TLS recommended)
1. Create a free HiveMQ Cloud cluster.
2. Create username/password.
3. Copy host (e.g. `xxxx.s1.eu.hivemq.cloud`) and use port `8883`.

### Or local Mosquitto with Docker

```powershell
docker run -d --name mosquitto -p 1883:1883 eclipse-mosquitto:2
```

## Stage 3 — Backend environment

```powershell
cd C:\Users\USER\lpg-detection\backend
Copy-Item .env.example .env
notepad .env
```

Edit `.env`:
- `MQTT_URL=mqtts://YOUR_HOST:8883` (or `mqtt://localhost:1883`)
- `MQTT_USERNAME` / `MQTT_PASSWORD`
- Keep `PORT=4000` and `CORS_ORIGIN=http://localhost:5173`

Install and start:

```powershell
npm install
npm run init-db
npm run dev
```

You should see: `Backend listening on http://localhost:4000`

History is stored in `backend/data/safety.json` (no native SQLite compiler required).

## Stage 4 — React dashboard

Open a **new** PowerShell window:

```powershell
cd C:\Users\USER\lpg-detection\dashboard
Copy-Item .env.example .env
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## Stage 5 — ESP32 Arduino setup

1. Arduino IDE → Boards Manager → install **esp32** by Espressif.
2. Select your ESP32 board and COM port.
3. Library Manager — install:
   - `PubSubClient` (Nick O'Leary)
   - `ArduinoJson` (Benoit Blanchon)
   - `ESP32Servo`
4. Open `firmware/esp32-gas-safety/esp32-gas-safety.ino`.
5. Edit `config.h`:
   - Wi-Fi SSID/password
   - MQTT host/user/password
   - `MQTT_USE_TLS` true for HiveMQ Cloud; false for local Mosquitto
6. Upload the sketch.
7. Open Serial Monitor at **115200** baud.

## Stage 6 — Hardware

Wire according to [hardware-wiring.md](hardware-wiring.md) and [circuit-diagram.md](circuit-diagram.md).

Power the servo from a separate 5V supply with common GND.

## Stage 7 — One-shot local start (recommended)

```powershell
cd C:\Users\USER\lpg-detection
.\scripts\start-local.ps1
```

This installs dependencies and opens backend (Node.js + Node-RED) + dashboard. Data is saved in `backend\data\safety.json`.

## Stage 8 — Vercel dashboard + live data (optional)

Vercel serves the UI only. Keep Node.js running for live MQTT/Socket.IO.

1. Deploy the GitHub repo on Vercel (see [hosting.md](hosting.md)).
2. Expose backend: `.\scripts\expose-backend.ps1` (install `cloudflared` first).
3. On the Vercel login page, paste the tunnel HTTPS URL as **Live backend URL**.

## Environment configuration summary

| File | Purpose |
|------|---------|
| `backend/.env` | Port, CORS, MQTT URL/auth, DB path |
| `dashboard/.env` | API + Socket.IO URL |
| `firmware/.../config.h` | Wi-Fi, MQTT, pins, thresholds |

## Beginner tip

Keep three windows open:
1. Backend PowerShell (`npm run dev`)
2. Dashboard PowerShell (`npm run dev`)
3. Arduino Serial Monitor
