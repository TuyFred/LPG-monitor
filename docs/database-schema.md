# Database Schema (JSON History Store)

The backend stores history in a portable JSON file at `backend/data/safety.json` (no native SQLite build tools required on Windows). Tables below are logical collections inside that file.

## ER Overview

```mermaid
erDiagram
  SENSOR_READINGS {
    int id PK
    text sensor
    real raw
    real level
    int valid
    text payload
    text created_at
  }
  ALARM_EVENTS {
    int id PK
    text type
    text severity
    text message
    int latched
    text payload
    text created_at
  }
  COMMAND_HISTORY {
    int id PK
    text action
    text source
    int accepted
    text reason
    text payload
    text created_at
  }
  DEVICE_EVENTS {
    int id PK
    text event_type
    text detail
    text created_at
  }
```

## Tables

### `sensor_readings`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto increment |
| sensor | TEXT | `mq2`, `mq6`, or `flame` |
| raw | REAL | ADC or 0/1 for flame |
| level | REAL | Normalized 0..1 relative indicator |
| valid | INTEGER | 1 valid / 0 invalid |
| payload | TEXT | Original JSON |
| created_at | TEXT | UTC timestamp |

### `alarm_events`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto increment |
| type | TEXT | e.g. `GAS_LEAK`, `FIRE`, `RESET` |
| severity | TEXT | `INFO`, `WARNING`, `CRITICAL` |
| message | TEXT | Human-readable detail |
| latched | INTEGER | Emergency latch flag |
| payload | TEXT | Original JSON |
| created_at | TEXT | UTC timestamp |

### `command_history`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto increment |
| action | TEXT | e.g. `SERVO_OPEN` |
| source | TEXT | `dashboard` / other |
| accepted | INTEGER | 1 forwarded / 0 rejected |
| reason | TEXT | Why accepted/rejected |
| payload | TEXT | Request JSON |
| created_at | TEXT | UTC timestamp |

### `device_events`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto increment |
| event_type | TEXT | `ONLINE` / `OFFLINE` |
| detail | TEXT | Extra info |
| created_at | TEXT | UTC timestamp |

## Notes

- File/schema is created automatically on backend start (`src/db/database.js`).
- You can also run `npm run init-db` inside `backend`.
- This history supports analytics charts; live safety does **not** depend on the store.
- Collections are capped (e.g. ~5000 sensor rows) to keep demos lightweight.
