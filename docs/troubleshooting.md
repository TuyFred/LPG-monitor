# Troubleshooting Guide

## ESP32 will not connect to Wi-Fi

- Double-check `WIFI_SSID` / `WIFI_PASSWORD` in `config.h` (2.4 GHz networks preferred).
- Move closer to the router; check Serial Monitor for reconnect messages.
- Avoid special characters issues by temporarily testing a simple SSID.

## MQTT connect fails (`rc=` errors)

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| rc=-2 / timeout | Wrong host/port or firewall | Verify HiveMQ host; port 8883 TLS or 1883 plain |
| rc=4 / 5 | Bad username/password | Reset broker credentials; update `config.h` and `.env` |
| TLS fail | `MQTT_USE_TLS` mismatch | Cloud: TLS true; local Mosquitto: false + port 1883 |

Backend tip: if Node connects but ESP32 does not, compare client credentials and TLS flags carefully.

## Dashboard shows offline / no graphs

1. Confirm backend is running on port 4000.
2. Confirm `dashboard/.env` points to `http://localhost:4000`.
3. Check browser console for CORS/socket errors.
4. Confirm MQTT subscription logs on backend.

## Servo jitters or resets ESP32

- Power servo from **external 5V**, not ESP32 3.3V.
- Share common GND.
- Add a bulk capacitor (e.g. 470 µF) near servo supply if needed.

## False gas alarms

- Allow full warm-up (default 90 s).
- Calibrate thresholds in `config.h` for your room baseline.
- Keep sensors away from alcohol vapors / smoke during idle demos.
- Remember readings are relative ADC, not ppm certificates.

## Flame sensor always triggered

- Many modules are active LOW; `FLAME_ACTIVE_LOW` is `true` by default.
- Adjust the module potentiometer.
- Avoid strong IR / sunlight directly into the sensor.

## Manual OPEN does nothing

- Mode must be `MANUAL`.
- Emergency latch must be clear.
- Backend rejects OPEN during emergency (HTTP 409) — check command history reason.
- ESP32 also rejects OPEN locally as a second safety layer.

## Safety reset rejected

Reset only succeeds when:
- Warm-up finished
- Sensors valid
- No flame
- Relative gas below warning thresholds

Clear the stimulus first, then reset.

## History file / database issues

This project uses `backend/data/safety.json` (pure JavaScript) so Windows students do not need Visual Studio Build Tools.

If history looks corrupt:

```powershell
cd C:\Users\USER\lpg-detection\backend
Remove-Item .\data\safety.json -ErrorAction SilentlyContinue
npm run init-db
npm run dev
```

## Port already in use

```powershell
netstat -ano | findstr :4000
netstat -ano | findstr :5173
```

Stop the conflicting process or change `PORT` / Vite port.

## Serial port busy

Close Serial Monitor before uploading firmware, then reopen at 115200.

## Academic presentation tip

Script the demo:
1. Show NORMAL online dashboard.
2. Switch to MANUAL and OPEN demo servo.
3. Trigger flame → immediate CLOSED + alarm.
4. Show rejected OPEN.
5. Show offline local alarm still works (optional).
6. Safety reset after inspection.
