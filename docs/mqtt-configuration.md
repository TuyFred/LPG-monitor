# MQTT Configuration

## Broker Options

### Option A — HiveMQ Cloud (recommended for TLS demo)
1. Create a free cluster at [HiveMQ Cloud](https://www.hivemq.com/mqtt-cloud-broker/).
2. Create a username/password credential.
3. Note the host, e.g. `xxxxxxxx.s1.eu.hivemq.cloud`, port `8883` (TLS).

### Option B — Local Mosquitto (Windows)
```powershell
# Example with Docker
docker run -it --name mosquitto -p 1883:1883 eclipse-mosquitto:2
```
Use `localhost` and port `1883` without TLS for local lab only.

## Topic Map

| Topic | Direction | Payload | Purpose |
|-------|-----------|---------|---------|
| `home/safety/mq2` | ESP32 → Broker | JSON | MQ-2 raw ADC + normalized level |
| `home/safety/mq6` | ESP32 → Broker | JSON | MQ-6 raw ADC + normalized level |
| `home/safety/flame` | ESP32 → Broker | JSON | Flame detected true/false |
| `home/safety/status` | ESP32 → Broker | JSON | Overall safety state |
| `home/safety/alarm` | ESP32 → Broker | JSON | Alarm events |
| `home/safety/mode` | ESP32 → Broker / Backend → ESP32 | JSON/text | `AUTOMATIC` / `MANUAL` |
| `home/safety/servo` | ESP32 → Broker | JSON | Demo servo position |
| `home/safety/command` | Backend → ESP32 | JSON | Authorized demo commands |
| `home/safety/device` | ESP32 → Broker | JSON | Heartbeat / online info |

## Example Payloads

### Sensor (`home/safety/mq6`)
```json
{
  "raw": 1842,
  "level": 0.42,
  "valid": true,
  "unit": "adc_relative",
  "ts": 1710000000
}
```

### Status (`home/safety/status`)
```json
{
  "condition": "NORMAL",
  "gasLeak": false,
  "flame": false,
  "warning": false,
  "emergency": false,
  "sensorFault": false,
  "warmup": false,
  "mode": "AUTOMATIC",
  "servo": "CLOSED",
  "ts": 1710000000
}
```

### Alarm (`home/safety/alarm`)
```json
{
  "type": "GAS_LEAK",
  "severity": "CRITICAL",
  "message": "LPG leakage threshold exceeded (relative MQ-6 indicator)",
  "latched": true,
  "ts": 1710000000
}
```

### Command (`home/safety/command`)
```json
{
  "action": "SERVO_OPEN",
  "source": "dashboard",
  "requestId": "req-123"
}
```

Allowed actions:
- `SERVO_OPEN` — demo only; rejected during emergency
- `SERVO_CLOSE`
- `SET_MODE_AUTOMATIC`
- `SET_MODE_MANUAL`
- `SAFETY_RESET` — only clears latch when sensors are safe

## QoS and Retain

| Topic family | QoS | Retain |
|--------------|-----|--------|
| Sensors | 0 or 1 | false |
| Status / mode / servo / device | 1 | true (last known) |
| Alarm | 1 | false |
| Command | 1 | false |

## TLS Notes

- ESP32 firmware supports HiveMQ TLS via `WiFiClientSecure` when `MQTT_USE_TLS` is `true` in `config.h`.
- For academic labs without certificates pinned, `setInsecure()` may be used **only for demos**; prefer CA verification in production.
- Backend uses `mqtts://` URL when TLS is enabled in `.env`.

## Authentication

Set matching credentials in:
- `firmware/esp32-gas-safety/config.h`
- `backend/.env`
