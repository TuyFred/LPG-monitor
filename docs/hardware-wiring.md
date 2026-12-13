# Hardware Connection Table

## Power and Ground

| Component | Power | Ground | Notes |
|-----------|-------|--------|-------|
| ESP32 Dev Board | 5V USB / VIN | GND | Use a stable USB supply (≥500 mA) |
| MQ-2 | 5V | GND | Needs warm-up (~60–180 s) |
| MQ-6 | 5V | GND | Needs warm-up (~60–180 s) |
| Flame sensor | 3.3V or 5V (module dependent) | GND | Prefer 3.3V-compatible modules |
| Servo (demo only) | 5V external recommended | GND common with ESP32 | Do **not** power large servo from ESP32 3.3V |
| Buzzer (active) | — | GND | Signal pin driven by GPIO |
| LEDs | — | GND via resistors | 220 Ω recommended |

> Share a common GND between ESP32, sensors, servo supply, and LEDs.

## GPIO Pin Map (ESP32)

| Component | ESP32 Pin | Direction | Notes |
|-----------|-----------|-----------|-------|
| MQ-2 analog (AO) | GPIO34 (D34) | Input (ADC1) | ADC1 only while Wi-Fi active |
| MQ-6 analog (AO) | GPIO35 (D35) | Input (ADC1) | ADC1 only while Wi-Fi active |
| Flame digital (DO) | GPIO27 (D27) | Input | Active LOW on many modules |
| Servo signal | GPIO18 | Output (PWM) | Demonstration regulator only |
| Buzzer | GPIO19 (D19) | Output | Active HIGH, 5 s on alarm |
| Red LED (alarm/event) | GPIO25 (D25) | Output | Through 220 Ω |
| Green LED (Wi-Fi) | GPIO26 (D26) | Output | On when Wi-Fi connected |
| Blue LED (power) | 3.3V + GND only | — | Hardware power indicator (no GPIO) |
| Board reset button | EN ↔ GND | Hardware | Momentary button: reboot ESP32 (safe CLOSED on boot) |
| Optional soft reset | GPIO0 / BOOT | Input (pull-up) | Hold ~2s for software safety reset when safe |

## Detailed Wiring

### MQ-2 Gas/Smoke Sensor
| MQ-2 Pin | Connects To |
|----------|-------------|
| VCC | 5V |
| GND | GND |
| AO | GPIO34 |
| DO | Not used (optional) |

### MQ-6 LPG Sensor
| MQ-6 Pin | Connects To |
|----------|-------------|
| VCC | 5V |
| GND | GND |
| AO | GPIO35 |
| DO | Not used (optional) |

### Flame Sensor
| Flame Pin | Connects To |
|-----------|-------------|
| VCC | 3.3V (preferred) |
| GND | GND |
| DO | GPIO27 |
| AO | Optional / unused |

### Servo Motor (Demonstration Only)
| Servo Wire | Connects To |
|------------|-------------|
| Brown/Black (GND) | GND |
| Red (VCC) | External 5V |
| Orange/Yellow (Signal) | GPIO18 |

**Angles used in firmware**
- CLOSED (safe): `0°`
- OPEN (demo): `90°`

### Buzzer
| Buzzer Pin | Connects To |
|------------|-------------|
| + / Signal | GPIO19 (D19) |
| − / GND | GND |

### Status LEDs
| LED | Meaning | Anode (via 220 Ω) | Cathode |
|-----|---------|-------------------|---------|
| Blue | Power | 3.3V | GND |
| Green | Wi-Fi connected | GPIO26 (D26) | GND |
| Red | Alarm / event | GPIO25 (D25) | GND |

> Blue LED is not controlled by code: wire `3.3V → 220Ω → blue LED → GND` so it lights whenever the board is powered.

## Bill of Materials (Suggested)

| Qty | Item |
|-----|------|
| 1 | ESP32 DevKit V1 / similar |
| 1 | MQ-2 module |
| 1 | MQ-6 module |
| 1 | IR flame sensor module |
| 1 | SG90 / MG90S hobby servo |
| 1 | Active buzzer |
| 3 | 5 mm LEDs (blue, yellow, red) |
| 3 | 220 Ω resistors |
| 1 | Breadboard + jumper wires |
| 1 | 5V USB power for ESP32 |
| 1 | Separate 5V supply for servo (recommended) |

## Physical Demo Tip

Mount the servo arm next to a **3D-printed or cardboard “regulator knob”** so students can see OPEN/CLOSED motion without touching real gas hardware.
