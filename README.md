# LPG Monitor

Smart IoT gas leakage detection and fire prevention system (ESP32 + MQTT + Node.js + React).

> Demo servo only — never connect to a live LPG regulator. MQ ADC values are relative indicators.

## Stack

- **ESP32** firmware — local emergency logic (works offline)
- **Node.js** backend — MQTT, Socket.IO, JSON history store
- **React** dashboard — glass UI with sidebar

## Quick start (Windows)

```powershell
cd backend
copy .env.example .env
npm install
npm run dev

# new terminal
cd dashboard
copy .env.example .env
npm install --script-shell "C:\Windows\System32\cmd.exe"
npm run dev
```

- Dashboard: http://localhost:5173  
- API: http://localhost:4000/api/health  

Flash `firmware/esp32-gas-safety` after editing `config.h` (Wi‑Fi + MQTT).

## Data saved

All captures are written to `backend/data/safety.json`:

- sensor readings
- alarms (flush immediately)
- commands (flush immediately)
- device online/offline events

## Hosting

See [docs/hosting.md](docs/hosting.md).

- **Vercel**: deploy `dashboard/` only; set `VITE_API_URL` + `VITE_SOCKET_URL` to your backend.
- **Backend**: Railway / Render / Fly (Socket.IO + MQTT need an always-on Node host).

## Docs

| Doc | Path |
|-----|------|
| Wiring | [docs/hardware-wiring.md](docs/hardware-wiring.md) |
| MQTT | [docs/mqtt-configuration.md](docs/mqtt-configuration.md) |
| Install | [docs/installation-windows.md](docs/installation-windows.md) |
| Testing | [docs/testing.md](docs/testing.md) |
| Hosting | [docs/hosting.md](docs/hosting.md) |

## Repo

https://github.com/TuyFred/LPG-monitor
