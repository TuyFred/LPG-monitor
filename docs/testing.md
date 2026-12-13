# Testing Instructions

Use this checklist for an academic demonstration.

## A. Backend unit smoke tests

With backend running:

```powershell
Invoke-RestMethod http://localhost:4000/api/health
Invoke-RestMethod http://localhost:4000/api/state
```

Expected: JSON with `ok: true` and a state snapshot.

## B. MQTT connectivity

1. Confirm backend log shows `[MQTT] Connected`.
2. Confirm ESP32 Serial Monitor shows `MQTT connecting... OK`.
3. Dashboard badges show MQTT up and ESP32 online after heartbeat.

## C. Sensor warm-up

1. Power ESP32.
2. Blue power LED is on (3.3V/GND); green LED off until Wi-Fi connects; condition `WARMUP`.
3. Wait ~90 seconds (configurable in `SENSOR_WARMUP_MS`).
4. Condition becomes `NORMAL` if sensors valid and no stimulus.

## D. Automatic mode — gas leak simulation

**Do not use real LPG.** Use a lighter gas burst near MQ-6 **briefly and carefully**, or temporarily lower `MQ6_ALARM_THRESHOLD` for a bench test, then restore it.

Expected:
1. Red LED on, buzzer pattern.
2. Demo servo moves to CLOSED.
3. Dashboard condition `GAS_LEAK`, emergency banner.
4. Alarm history gains a `GAS_LEAK` entry.
5. OPEN button disabled / rejected.

## E. Flame detection

Carefully bring a lighter flame into the flame-sensor field of view (short distance, supervised).

Expected:
1. Immediate critical alarm.
2. Servo CLOSED.
3. Condition `FIRE`.
4. Works even if you unplug the router after MQTT was already used — local logic continues.

## F. Offline emergency (critical safety test)

1. After system is running, turn off Wi-Fi on ESP32 (or stop the broker).
2. Trigger flame or gas threshold locally.
3. Confirm buzzer + red LED + servo CLOSED still happen.
4. Dashboard may go offline — that must **not** prevent local protection.

## G. Manual mode controls

1. Click **Manual mode**.
2. Ensure no emergency.
3. Click **OPEN** → servo indicator OPEN, physical arm moves.
4. Click **CLOSE** → returns CLOSED.
5. Trigger emergency while OPEN → must force CLOSED.
6. Attempt OPEN during emergency → rejected in UI/backend and on ESP32.

## H. Safety reset

1. Clear the stimulus (no flame / relative gas below warn).
2. Click **Safety reset** (or hold BOOT ~2s on ESP32).
3. Reset accepted only when safe.
4. Confirm latch clears and buzzer stops.
5. Confirm system does **not** auto-OPEN after reset.

## I. Sensor fault

1. Temporarily disconnect MQ AO (safe bench only).
2. Expect `SENSOR_FAULT` / warning path and closed demo servo.
3. Reconnect and wait for valid readings.

## J. Analytics

1. Generate a few alarms over time.
2. Open Analytics section → refresh.
3. Confirm totals and daily alarm bars update.

## Pass criteria

| Requirement | Pass? |
|-------------|-------|
| Local emergency without internet | |
| Manual OPEN blocked in emergency | |
| No auto-reopen after alarm | |
| Detection active in manual mode | |
| Dashboard live graphs | |
| Alarm + command history saved | |
