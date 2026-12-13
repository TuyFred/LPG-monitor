#ifndef CONFIG_H
#define CONFIG_H

// =============================================================================
// Wi-Fi credentials — edit before flashing
// =============================================================================
#define WIFI_SSID           "YOUR_WIFI_SSID"
#define WIFI_PASSWORD       "YOUR_WIFI_PASSWORD"

// =============================================================================
// MQTT broker — HiveMQ Cloud example (TLS) or local Mosquitto
// =============================================================================
#define MQTT_HOST           "xxxxxxxx.s1.eu.hivemq.cloud"
#define MQTT_PORT           8883
#define MQTT_USER           "your_mqtt_username"
#define MQTT_PASSWORD       "your_mqtt_password"
#define MQTT_CLIENT_ID      "esp32-gas-safety-01"
#define MQTT_USE_TLS        true

// Set false + port 1883 for local Mosquitto without TLS
// #define MQTT_HOST        "192.168.1.10"
// #define MQTT_PORT        1883
// #define MQTT_USE_TLS     false

// =============================================================================
// MQTT topics
// =============================================================================
#define TOPIC_MQ2           "home/safety/mq2"
#define TOPIC_MQ6           "home/safety/mq6"
#define TOPIC_FLAME         "home/safety/flame"
#define TOPIC_STATUS        "home/safety/status"
#define TOPIC_ALARM         "home/safety/alarm"
#define TOPIC_MODE          "home/safety/mode"
#define TOPIC_SERVO         "home/safety/servo"
#define TOPIC_COMMAND       "home/safety/command"
#define TOPIC_DEVICE        "home/safety/device"

// =============================================================================
// GPIO pins (Arduino IDE "Dx" labels = GPIO numbers on most ESP32 DevKit boards)
// =============================================================================
#define PIN_MQ2             34   // D34 MQ-2 AO
#define PIN_MQ6             35   // D35 MQ-6 AO
#define PIN_FLAME           27   // D27 Flame DO
#define PIN_SERVO           18   // Demo servo signal
#define PIN_BUZZER          19   // D19 buzzer
#define PIN_LED_RED         25   // D25 alarm / event
#define PIN_LED_GREEN       26   // D26 Wi-Fi connected
// Blue LED is hardware-only: 3.3V --[220R]--> LED --> GND (no GPIO)
// Physical EN button (EN to GND) reboots the board — firmware starts CLOSED.
#define PIN_RESET_BTN       0    // Optional BOOT soft safety reset (hold ~2s)

// =============================================================================
// Demo servo angles (demonstration regulator model ONLY)
// =============================================================================
#define SERVO_ANGLE_CLOSED  0
#define SERVO_ANGLE_OPEN    90

// =============================================================================
// Sensor thresholds (relative ADC indicators — NOT certified ppm)
// Tune after warm-up in your room conditions.
// =============================================================================
#define MQ_ADC_MIN_VALID    50
#define MQ_ADC_MAX_VALID    4090
#define MQ2_WARN_THRESHOLD  1200
#define MQ2_ALARM_THRESHOLD 2200
#define MQ6_WARN_THRESHOLD  1100
#define MQ6_ALARM_THRESHOLD 2000

// Flame modules often output LOW when flame is detected
#define FLAME_ACTIVE_LOW    true

// Warm-up before alarm decisions (ms)
#define SENSOR_WARMUP_MS    90000UL

// Publish / sample intervals
#define SAMPLE_INTERVAL_MS  500UL
#define PUBLISH_INTERVAL_MS 2000UL
#define HEARTBEAT_MS        10000UL

// Buzzer sounds for 5 seconds on alarm, then stops
#define BUZZER_DURATION_MS  5000UL

#endif
