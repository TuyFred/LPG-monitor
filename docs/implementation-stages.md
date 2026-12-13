# Implementation Stages (Beginner Walkthrough)

This project is built in six stages. Complete them in order.

## Stage 1 — Understand the safety model

1. ESP32 reads MQ-2, MQ-6, and flame locally.
2. If danger is detected, ESP32 alarms and forces the **demo** servo CLOSED.
3. MQTT only reports state and receives demo commands.
4. Backend / dashboard never own emergency authority.

## Stage 2 — Wire the hardware

1. Follow `hardware-wiring.md`.
2. Common GND everywhere.
3. External 5V for servo.
4. Label CLOSED = safe on the demo knob.

## Stage 3 — Flash ESP32 firmware

1. Edit `firmware/esp32-gas-safety/config.h`.
2. Install libraries listed in the `.ino` header comment.
3. Upload and watch Serial Monitor.
4. Confirm warm-up, then NORMAL.

## Stage 4 — Configure MQTT

1. Create HiveMQ Cloud credentials (or run Mosquitto).
2. Match topics in `docs/mqtt-configuration.md`.
3. Put the same credentials in ESP32 `config.h` and `backend/.env`.

## Stage 5 — Run Node.js backend

1. `cd backend`
2. Copy `.env.example` → `.env` and edit.
3. `npm install`
4. `npm run dev`
5. Hit `/api/health` to verify.

Backend jobs:
- Subscribe to ESP32 topics
- Save history in SQLite
- Broadcast Socket.IO events
- Gate manual OPEN during emergency (device still has final say)

## Stage 6 — Launch React dashboard

1. `cd dashboard`
2. Copy `.env.example` → `.env`
3. `npm install`
4. `npm run dev`
5. Open http://localhost:5173

Use the six dashboard sections to demonstrate overview, sensors, demo servo, alarms, device info, and analytics.

## Stage 7 — Validate with the test plan

Run every item in `testing.md`, especially:
- offline local alarm
- emergency overrides manual OPEN
- no automatic reopen after alarm
