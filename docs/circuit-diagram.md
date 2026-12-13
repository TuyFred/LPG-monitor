# ESP32 Circuit and Wiring Diagram

## Mermaid Block Diagram

```mermaid
flowchart LR
  subgraph Power
    USB[USB 5V ESP32]
    EXT[External 5V Servo]
    GND[Common GND]
  end

  subgraph Sensors
    MQ2[MQ-2 AO]
    MQ6[MQ-6 AO]
    FLAME[Flame DO]
  end

  subgraph Actuators
    SERVO[Demo Servo Signal]
    BUZ[Buzzer]
    LEDB[Blue LED]
    LEDY[Yellow LED]
    LEDR[Red LED]
  end

  ESP32[ESP32]

  MQ2 -->|GPIO34| ESP32
  MQ6 -->|GPIO35| ESP32
  FLAME -->|GPIO27| ESP32
  ESP32 -->|GPIO18| SERVO
  ESP32 -->|GPIO25| BUZ
  ESP32 -->|GPIO26| LEDB
  ESP32 -->|GPIO14| LEDY
  ESP32 -->|GPIO12| LEDR
  USB --> ESP32
  EXT --> SERVO
  GND --- ESP32
  GND --- Sensors
  GND --- Actuators
```

## ASCII Wiring Overview

```text
                     +5V (USB) ----------------+------------------+
                                               |                  |
                     +5V (EXT servo supply) ---+---- Servo VCC    |
                                               |                  |
    MQ-2 VCC ---- 5V                           |                  |
    MQ-6 VCC ---- 5V                           |                  |
    Flame VCC --- 3.3V                         |                  |
                                               |                  |
    MQ-2 AO  ---- GPIO34                       |                  |
    MQ-6 AO  ---- GPIO35                       |                  |
    Flame DO ---- GPIO27                       |                  |
                                               |                  |
    Servo SIG --- GPIO18 <---------------------+                  |
    Buzzer  + --- GPIO25                                          |
    Blue LED ---- GPIO26 --[220R]--|>|-- GND                      |
    Yellow LED -- GPIO14 --[220R]--|>|-- GND                      |
    Red LED ----- GPIO12 --[220R]--|>|-- GND                      |
                                               |                  |
    All GND -----------------------------------+------------------+
```

## Safety Defaults Encoded in Hardware Behavior

1. On boot / brown-out: firmware forces servo CLOSED, red LED off until sensors stabilize.
2. MQ sensors warm up before alarm decisions.
3. Disconnected ADC (stuck 0 / out of range) raises sensor-fault warning, not a gas concentration claim.
4. Demo servo never drives a pressurized LPG regulator.

## Recommended Layout on Breadboard

1. Place ESP32 on one side.
2. MQ-2 and MQ-6 on the opposite side with short analog wires.
3. Keep servo power wires short and use external 5V.
4. Keep LED resistors close to LED anodes.
5. Label OPEN / CLOSED positions on the demo knob.
