/**
 * Smart IoT Gas Leakage Detection and Fire Prevention System
 * ESP32 — single-file sketch (no config.h).
 *
 * SAFETY:
 * - Servo is DEMO regulator model only — never a live LPG valve.
 * - MQ ADC values are relative, not certified ppm.
 * - Local emergency logic runs even if Wi-Fi/MQTT are down.
 *
 * Libraries (Arduino Library Manager):
 * - PubSubClient by Nick O'Leary
 * - ArduinoJson by Benoit Blanchon
 * - ESP32Servo
 *
 * Open this FOLDER in Arduino IDE, select ESP32 board, upload to COM port.
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>

// -----------------------------------------------------------------------------
// USER CONFIGURATION
// MQTT: public EMQX — anonymous (no username / password)
// -----------------------------------------------------------------------------
const char* WIFI_SSID = "net";
const char* WIFI_PASSWORD = "1234567890";

// Public broker (must match backend MQTT_URL). rc=-2 = DNS/TCP failed (Wi‑Fi/firewall).
const char* MQTT_BROKER = "broker.emqx.io";
const uint16_t MQTT_PORT = 1883;

// Must match backend topics (gas-safety/esp32-01/...)
const char* TOPIC_MQ2 = "gas-safety/esp32-01/mq2";
const char* TOPIC_MQ6 = "gas-safety/esp32-01/mq6";
const char* TOPIC_FLAME = "gas-safety/esp32-01/flame";
const char* TOPIC_STATUS = "gas-safety/esp32-01/status";
const char* TOPIC_SERVO = "gas-safety/esp32-01/servo";
const char* TOPIC_MODE = "gas-safety/esp32-01/mode";
const char* TOPIC_ALARM = "gas-safety/esp32-01/alarm";
const char* TOPIC_DEVICE = "gas-safety/esp32-01/device";
const char* TOPIC_COMMAND = "gas-safety/esp32-01/command";

// Pins
#define PIN_MQ2 34
#define PIN_MQ6 35
#define PIN_FLAME 27
#define PIN_SERVO 18
#define PIN_BUZZER 19
#define PIN_LED_GREEN 26  // ON = Wi‑Fi connected
#define PIN_LED_RED 25    // ON = critical alarm only (gas/fire)
// Optional: hold GPIO23 to GND ~2s for SAFETY_RESET when safe
#define PIN_RESET_BTN 23
// Blue LED: wire to 3.3V / GND only (power indicator — no GPIO)

// Flame D0: 1 = LOW means flame (common). Set 0 if your module is inverted.
#define FLAME_ACTIVE_LOW 1
// Require N samples before latching flame (stops false red from noise/wiring)
#define FLAME_CONFIRM_SAMPLES 4

#define MQ2_WARN_THRESHOLD 1800
#define MQ2_ALARM_THRESHOLD 2500
#define MQ6_WARN_THRESHOLD 1800
#define MQ6_ALARM_THRESHOLD 2500

#define SENSOR_WARMUP_MS 60000UL
#define SAMPLE_INTERVAL_MS 500UL
#define PUBLISH_INTERVAL_MS 2000UL
#define HEARTBEAT_MS 10000UL
#define BUZZER_DURATION_MS 5000UL
#define MQTT_RETRY_MS 8000UL

#define SERVO_ANGLE_CLOSED 0
#define SERVO_ANGLE_OPEN 90

enum OperatingMode { MODE_AUTOMATIC = 0, MODE_MANUAL = 1 };
enum SafetyCondition {
  COND_WARMUP = 0,
  COND_NORMAL,
  COND_WARNING,
  COND_GAS_LEAK,
  COND_FIRE,
  COND_SENSOR_FAULT
};
enum ServoPosition { SERVO_CLOSED = 0, SERVO_OPEN = 1 };

Servo demoServo;
WiFiClient wifiPlain;
PubSubClient mqttClient(wifiPlain);

OperatingMode operatingMode = MODE_AUTOMATIC;
SafetyCondition condition = COND_WARMUP;
ServoPosition servoPosition = SERVO_CLOSED;

bool emergencyLatched = false;
bool gasLeakActive = false;
bool flameActive = false;
bool flameRaw = false;
bool warningActive = false;
bool sensorFault = false;
bool mqttConnected = false;

int mq2Raw = 0;
int mq6Raw = 0;
float mq2Level = 0.0f;
float mq6Level = 0.0f;
bool mq2Valid = true;
bool mq6Valid = true;

char mqttClientId[28];
uint8_t flameHitCount = 0;

unsigned long bootMs = 0;
unsigned long lastSampleMs = 0;
unsigned long lastPublishMs = 0;
unsigned long lastHeartbeatMs = 0;
unsigned long buzzerStartMs = 0;
bool buzzerActive = false;
bool prevCritical = false;

unsigned long resetBtnPressStart = 0;
bool resetBtnArmed = false;

void setupPins();
void setupServoSafeClosed();
void setupWiFi();
void setupMqtt();
void reconnectMqtt();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void sampleSensors();
void evaluateSafety();
void applyActuators();
void handleLocalResetButton();
void publishTelemetry(bool force);
void publishAlarm(const char* type, const char* severity, const char* message);
void publishDeviceHeartbeat();
void setDemoServo(ServoPosition pos);
void processCommand(const String& json);
bool sensorsAreSafeForReset();
bool inWarmup();
const char* conditionToString(SafetyCondition c);
const char* modeToString(OperatingMode m);
const char* servoToString(ServoPosition p);

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println(F("=== Smart Gas Safety Demo (ESP32) ==="));
  Serial.println(F("DEMO SERVO ONLY — never control a live LPG regulator."));

  bootMs = millis();
  setupPins();
  setupServoSafeClosed();

  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  setupWiFi();
  setupMqtt();

  Serial.println(F("Warm-up started. Alarms deferred until warm-up ends."));
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    static unsigned long lastWifiAttempt = 0;
    if (millis() - lastWifiAttempt > 10000UL) {
      lastWifiAttempt = millis();
      Serial.println(F("Wi-Fi lost. Reconnecting..."));
      WiFi.reconnect();
    }
  } else {
    if (!mqttClient.connected()) {
      reconnectMqtt();
    } else {
      mqttClient.loop();
    }
  }

  unsigned long now = millis();

  if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = now;
    sampleSensors();
    evaluateSafety();
    applyActuators();
  }

  handleLocalResetButton();

  if (now - lastPublishMs >= PUBLISH_INTERVAL_MS) {
    lastPublishMs = now;
    publishTelemetry(false);
    // Compact live debug for MQ + flame + LEDs
    Serial.print(F("MQ2="));
    Serial.print(mq2Raw);
    Serial.print(F(" MQ6="));
    Serial.print(mq6Raw);
    Serial.print(F(" flameRaw="));
    Serial.print(flameRaw ? 1 : 0);
    Serial.print(F(" flame="));
    Serial.print(flameActive ? 1 : 0);
    Serial.print(F(" cond="));
    Serial.print(conditionToString(condition));
    Serial.print(F(" wifi="));
    Serial.print(WiFi.status() == WL_CONNECTED ? 1 : 0);
    Serial.print(F(" mqtt="));
    Serial.println(mqttClient.connected() ? 1 : 0);
  }

  if (now - lastHeartbeatMs >= HEARTBEAT_MS) {
    lastHeartbeatMs = now;
    publishDeviceHeartbeat();
  }
}

void setupPins() {
  pinMode(PIN_MQ2, INPUT);
  pinMode(PIN_MQ6, INPUT);
  pinMode(PIN_FLAME, INPUT_PULLUP);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_RESET_BTN, INPUT_PULLUP);

  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
}

void setupServoSafeClosed() {
  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  demoServo.setPeriodHertz(50);
  demoServo.attach(PIN_SERVO, 500, 2400);
  setDemoServo(SERVO_CLOSED);
  Serial.println(F("Demo servo forced to CLOSED (safe default)."));
}

void setDemoServo(ServoPosition pos) {
  servoPosition = pos;
  int angle = (pos == SERVO_OPEN) ? SERVO_ANGLE_OPEN : SERVO_ANGLE_CLOSED;
  demoServo.write(angle);
}

void buildMqttClientId() {
  uint64_t mac = ESP.getEfuseMac();
  snprintf(mqttClientId, sizeof(mqttClientId), "esp32-gas-%04X", (uint16_t)(mac & 0xFFFF));
}

void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print(F("Connecting Wi-Fi"));
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 25000UL) {
    delay(400);
    Serial.print('.');
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("Wi-Fi OK: "));
    Serial.println(WiFi.localIP());
    Serial.print(F("RSSI: "));
    Serial.println(WiFi.RSSI());
    delay(500);  // let DNS stack settle before MQTT
  } else {
    Serial.println(F("Wi-Fi failed — local safety continues offline."));
  }
}

void setupMqtt() {
  buildMqttClientId();
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);
  mqttClient.setKeepAlive(45);
  mqttClient.setSocketTimeout(15);
  Serial.print(F("MQTT clientId="));
  Serial.println(mqttClientId);
  Serial.println(F("LED map: GREEN=WiFi | RED=critical gas/fire | BLUE=power(3.3V) | BUZZER=5s alarm"));
}

void reconnectMqtt() {
  static unsigned long lastAttempt = 0;
  if (millis() - lastAttempt < MQTT_RETRY_MS) return;
  lastAttempt = millis();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println(F("MQTT skip — Wi-Fi down"));
    mqttConnected = false;
    return;
  }

  IPAddress ip;
  Serial.print(F("DNS broker.emqx.io -> "));
  if (!WiFi.hostByName(MQTT_BROKER, ip)) {
    Serial.println(F("FAIL — check internet on this Wi‑Fi (rc=-2)"));
    mqttConnected = false;
    return;
  }
  Serial.println(ip);

  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  // Also try by IP if hostname connect fails
  mqttClient.disconnect();
  delay(100);

  Serial.print(F("MQTT connecting (anonymous) "));
  Serial.print(MQTT_BROKER);
  Serial.print(F(" ... "));
  bool ok = mqttClient.connect(mqttClientId);
  if (!ok) {
    Serial.print(F("host failed rc="));
    Serial.print(mqttClient.state());
    Serial.print(F(" — try IP ... "));
    mqttClient.setServer(ip, MQTT_PORT);
    delay(50);
    ok = mqttClient.connect(mqttClientId);
  }

  if (ok) {
    Serial.println(F("OK"));
    mqttConnected = true;
    // Only subscribe to commands — do NOT subscribe to /mode (avoids echo loop)
    mqttClient.subscribe(TOPIC_COMMAND, 1);
    publishDeviceHeartbeat();
    publishTelemetry(true);
  } else {
    mqttConnected = false;
    Serial.print(F("failed, rc="));
    Serial.println(mqttClient.state());
    Serial.println(F("Tip: phone-hotspot Wi‑Fi often works if school Wi‑Fi blocks port 1883"));
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String msg;
  msg.reserve(length + 1);
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }

  Serial.print(F("MQTT RX ["));
  Serial.print(topic);
  Serial.print(F("] "));
  Serial.println(msg);

  if (strcmp(topic, TOPIC_COMMAND) == 0) {
    processCommand(msg);
  } else if (strcmp(topic, TOPIC_MODE) == 0) {
    String upper = msg;
    upper.trim();
    upper.toUpperCase();
    if (upper.indexOf("MANUAL") >= 0) {
      operatingMode = MODE_MANUAL;
    } else if (upper.indexOf("AUTOMATIC") >= 0 || upper.indexOf("AUTO") >= 0) {
      operatingMode = MODE_AUTOMATIC;
      if (!emergencyLatched) {
        setDemoServo(SERVO_CLOSED);
      }
    }
    publishTelemetry(true);
  }
}

float normalizeAdc(int raw) {
  float n = (float)raw / 4095.0f;
  if (n < 0.0f) n = 0.0f;
  if (n > 1.0f) n = 1.0f;
  return n;
}

void sampleSensors() {
  // Average a few ADC reads — MQ modules are noisy
  long sum2 = 0;
  long sum6 = 0;
  for (int i = 0; i < 4; i++) {
    sum2 += analogRead(PIN_MQ2);
    sum6 += analogRead(PIN_MQ6);
    delay(2);
  }
  mq2Raw = (int)(sum2 / 4);
  mq6Raw = (int)(sum6 / 4);
  // Relative ADC always usable for demo graphs (0 is valid “clean air / cold”)
  mq2Valid = true;
  mq6Valid = true;
  mq2Level = normalizeAdc(mq2Raw);
  mq6Level = normalizeAdc(mq6Raw);
  sensorFault = false;

  int flameReading = digitalRead(PIN_FLAME);
#if FLAME_ACTIVE_LOW
  flameRaw = (flameReading == LOW);
#else
  flameRaw = (flameReading == HIGH);
#endif

  // Debounce flame so a floating / noisy DO does not keep RED on forever
  if (flameRaw) {
    if (flameHitCount < 255) flameHitCount++;
  } else {
    flameHitCount = 0;
  }
  flameActive = (flameHitCount >= FLAME_CONFIRM_SAMPLES);
}

bool inWarmup() {
  return (millis() - bootMs) < SENSOR_WARMUP_MS;
}

void evaluateSafety() {
  if (inWarmup()) {
    condition = COND_WARMUP;
    warningActive = false;
    gasLeakActive = false;
    if (flameActive) {
      condition = COND_FIRE;
      emergencyLatched = true;
      gasLeakActive = false;
      warningActive = false;
      setDemoServo(SERVO_CLOSED);
      publishAlarm("FIRE", "CRITICAL", "Flame detected during warm-up");
    }
    return;
  }

  if (sensorFault) {
    condition = COND_SENSOR_FAULT;
    warningActive = true;
    setDemoServo(SERVO_CLOSED);
    return;
  }

  bool gasWarn = (mq2Raw >= MQ2_WARN_THRESHOLD) || (mq6Raw >= MQ6_WARN_THRESHOLD);
  bool gasAlarm = (mq2Raw >= MQ2_ALARM_THRESHOLD) || (mq6Raw >= MQ6_ALARM_THRESHOLD);

  if (flameActive) {
    if (!emergencyLatched || condition != COND_FIRE) {
      publishAlarm("FIRE", "CRITICAL", "Flame detected — critical alarm");
    }
    condition = COND_FIRE;
    emergencyLatched = true;
    gasLeakActive = gasAlarm;
    warningActive = false;
    setDemoServo(SERVO_CLOSED);
    return;
  }

  if (gasAlarm) {
    if (!emergencyLatched || condition != COND_GAS_LEAK) {
      publishAlarm("GAS_LEAK", "CRITICAL",
                   "LPG/smoke relative threshold exceeded (not certified ppm)");
    }
    condition = COND_GAS_LEAK;
    emergencyLatched = true;
    gasLeakActive = true;
    warningActive = false;
    setDemoServo(SERVO_CLOSED);
    return;
  }

  if (emergencyLatched) {
    setDemoServo(SERVO_CLOSED);
    if (condition != COND_FIRE && condition != COND_GAS_LEAK) {
      condition = COND_GAS_LEAK;
    }
    gasLeakActive = true;
    return;
  }

  if (gasWarn) {
    condition = COND_WARNING;
    warningActive = true;
    gasLeakActive = false;
    if (operatingMode == MODE_AUTOMATIC) {
      setDemoServo(SERVO_CLOSED);
    }
    return;
  }

  condition = COND_NORMAL;
  warningActive = false;
  gasLeakActive = false;

  if (operatingMode == MODE_AUTOMATIC) {
    setDemoServo(SERVO_CLOSED);
  }
}

void applyActuators() {
  // --- LED / buzzer roles (each has one job) ---
  // GREEN : Wi‑Fi connected
  // RED   : critical only (FIRE / GAS_LEAK / emergency latch) — not warning/warmup
  // BLUE  : power (wired to 3.3V/GND, not driven here)
  // BUZZER: 5 seconds when a critical alarm *starts*
  bool critical =
      emergencyLatched || condition == COND_FIRE || condition == COND_GAS_LEAK;

  digitalWrite(PIN_LED_GREEN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);
  digitalWrite(PIN_LED_RED, critical ? HIGH : LOW);

  if (critical && !prevCritical) {
    buzzerStartMs = millis();
    buzzerActive = true;
    digitalWrite(PIN_BUZZER, HIGH);
  }

  if (!critical) {
    buzzerActive = false;
    digitalWrite(PIN_BUZZER, LOW);
  } else if (buzzerActive) {
    if (millis() - buzzerStartMs >= BUZZER_DURATION_MS) {
      buzzerActive = false;
      digitalWrite(PIN_BUZZER, LOW);
    } else {
      digitalWrite(PIN_BUZZER, HIGH);
    }
  } else {
    digitalWrite(PIN_BUZZER, LOW);
  }

  prevCritical = critical;
}

bool sensorsAreSafeForReset() {
  if (inWarmup()) return false;
  if (sensorFault) return false;
  if (flameActive) return false;
  if (mq2Raw >= MQ2_WARN_THRESHOLD || mq6Raw >= MQ6_WARN_THRESHOLD) return false;
  return true;
}

void handleLocalResetButton() {
  bool pressed = digitalRead(PIN_RESET_BTN) == LOW;
  if (pressed) {
    if (!resetBtnArmed) {
      resetBtnArmed = true;
      resetBtnPressStart = millis();
    } else if (millis() - resetBtnPressStart > 2000UL) {
      if (emergencyLatched && sensorsAreSafeForReset()) {
        emergencyLatched = false;
        gasLeakActive = false;
        condition = COND_NORMAL;
        buzzerActive = false;
        prevCritical = false;
        digitalWrite(PIN_BUZZER, LOW);
        digitalWrite(PIN_LED_RED, LOW);
        Serial.println(F("Local SAFETY RESET accepted."));
        publishAlarm("RESET", "INFO", "Local safety reset after inspection");
        publishTelemetry(true);
      } else {
        Serial.println(F("Local SAFETY RESET rejected — conditions not safe."));
      }
      resetBtnArmed = false;
      unsigned long waitStart = millis();
      while (digitalRead(PIN_RESET_BTN) == LOW && millis() - waitStart < 5000UL) {
        delay(20);
      }
    }
  } else {
    resetBtnArmed = false;
  }
}

void processCommand(const String& json) {
  StaticJsonDocument<384> doc;
  DeserializationError err = deserializeJson(doc, json);
  if (err) {
    Serial.println(F("Bad command JSON"));
    return;
  }

  const char* action = doc["action"] | "";
  String act = String(action);
  act.toUpperCase();

  if (act == "SET_MODE_MANUAL") {
    operatingMode = MODE_MANUAL;
    Serial.println(F("Mode -> MANUAL"));
    publishTelemetry(true);
    return;
  }

  if (act == "SET_MODE_AUTOMATIC") {
    operatingMode = MODE_AUTOMATIC;
    if (!emergencyLatched) setDemoServo(SERVO_CLOSED);
    Serial.println(F("Mode -> AUTOMATIC"));
    publishTelemetry(true);
    return;
  }

  if (act == "SAFETY_RESET") {
    if (sensorsAreSafeForReset()) {
      emergencyLatched = false;
      gasLeakActive = false;
      condition = COND_NORMAL;
      buzzerActive = false;
      prevCritical = false;
      digitalWrite(PIN_BUZZER, LOW);
      digitalWrite(PIN_LED_RED, LOW);
      publishAlarm("RESET", "INFO", "Remote safety reset after inspection");
      publishTelemetry(true);
      Serial.println(F("Remote SAFETY RESET accepted."));
    } else {
      publishAlarm("RESET_REJECTED", "WARNING", "Reset rejected — unsafe or warm-up");
      Serial.println(F("Remote SAFETY RESET rejected."));
    }
    return;
  }

  if (act == "SERVO_CLOSE" || act == "SERVO_OPEN") {
    if (operatingMode != MODE_MANUAL) {
      Serial.println(F("Servo move rejected — switch to MANUAL mode."));
      publishAlarm("COMMAND_REJECTED", "WARNING", "OPEN/CLOSE only in MANUAL mode");
      return;
    }

    if (act == "SERVO_CLOSE") {
      setDemoServo(SERVO_CLOSED);
      publishTelemetry(true);
      return;
    }

    if (emergencyLatched || flameActive || gasLeakActive ||
        condition == COND_FIRE || condition == COND_GAS_LEAK) {
      Serial.println(F("SERVO_OPEN rejected — emergency override active."));
      publishAlarm("COMMAND_REJECTED", "WARNING",
                   "OPEN rejected during emergency (demo servo forced CLOSED)");
      setDemoServo(SERVO_CLOSED);
      publishTelemetry(true);
      return;
    }

    setDemoServo(SERVO_OPEN);
    publishTelemetry(true);
    return;
  }

  Serial.print(F("Unknown action: "));
  Serial.println(act);
}

void publishJson(const char* topic, const JsonDocument& doc, bool retained) {
  if (!mqttClient.connected()) return;
  char buffer[512];
  size_t n = serializeJson(doc, buffer, sizeof(buffer));
  mqttClient.publish(topic, (const uint8_t*)buffer, n, retained);
}

void publishTelemetry(bool force) {
  (void)force;
  if (!mqttClient.connected()) return;

  unsigned long ts = millis() / 1000UL;

  {
    StaticJsonDocument<192> doc;
    doc["raw"] = mq2Raw;
    doc["level"] = mq2Level;
    doc["valid"] = mq2Valid;
    doc["unit"] = "adc_relative";
    doc["note"] = "Not certified gas concentration";
    doc["ts"] = ts;
    publishJson(TOPIC_MQ2, doc, false);
  }

  {
    StaticJsonDocument<192> doc;
    doc["raw"] = mq6Raw;
    doc["level"] = mq6Level;
    doc["valid"] = mq6Valid;
    doc["unit"] = "adc_relative";
    doc["note"] = "Not certified gas concentration";
    doc["ts"] = ts;
    publishJson(TOPIC_MQ6, doc, false);
  }

  {
    StaticJsonDocument<128> doc;
    doc["detected"] = flameActive;
    doc["ts"] = ts;
    publishJson(TOPIC_FLAME, doc, false);
  }

  {
    StaticJsonDocument<320> doc;
    doc["condition"] = conditionToString(condition);
    doc["gasLeak"] = gasLeakActive || condition == COND_GAS_LEAK;
    doc["flame"] = flameActive;
    doc["warning"] = warningActive;
    doc["emergency"] = emergencyLatched;
    doc["sensorFault"] = sensorFault;
    doc["warmup"] = inWarmup();
    doc["mode"] = modeToString(operatingMode);
    doc["servo"] = servoToString(servoPosition);
    doc["ts"] = ts;
    publishJson(TOPIC_STATUS, doc, true);
  }

  {
    StaticJsonDocument<160> doc;
    doc["position"] = servoToString(servoPosition);
    doc["angle"] = (servoPosition == SERVO_OPEN) ? SERVO_ANGLE_OPEN : SERVO_ANGLE_CLOSED;
    doc["demoOnly"] = true;
    doc["emergencyOverride"] = emergencyLatched;
    doc["ts"] = ts;
    publishJson(TOPIC_SERVO, doc, true);
  }

  {
    StaticJsonDocument<96> doc;
    doc["mode"] = modeToString(operatingMode);
    doc["ts"] = ts;
    publishJson(TOPIC_MODE, doc, true);
  }
}

void publishAlarm(const char* type, const char* severity, const char* message) {
  if (!mqttClient.connected()) {
    Serial.print(F("ALARM (offline): "));
    Serial.println(message);
    return;
  }
  StaticJsonDocument<256> doc;
  doc["type"] = type;
  doc["severity"] = severity;
  doc["message"] = message;
  doc["latched"] = emergencyLatched;
  doc["ts"] = millis() / 1000UL;
  publishJson(TOPIC_ALARM, doc, false);
}

void publishDeviceHeartbeat() {
  if (!mqttClient.connected()) return;
  StaticJsonDocument<256> doc;
  doc["id"] = mqttClientId;
  doc["online"] = true;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptimeSec"] = (millis() - bootMs) / 1000UL;
  doc["warmup"] = inWarmup();
  doc["firmware"] = "1.2.0-emqx";
  doc["ts"] = millis() / 1000UL;
  publishJson(TOPIC_DEVICE, doc, true);
}

const char* conditionToString(SafetyCondition c) {
  switch (c) {
    case COND_WARMUP: return "WARMUP";
    case COND_NORMAL: return "NORMAL";
    case COND_WARNING: return "WARNING";
    case COND_GAS_LEAK: return "GAS_LEAK";
    case COND_FIRE: return "FIRE";
    case COND_SENSOR_FAULT: return "SENSOR_FAULT";
    default: return "UNKNOWN";
  }
}

const char* modeToString(OperatingMode m) {
  return m == MODE_MANUAL ? "MANUAL" : "AUTOMATIC";
}

const char* servoToString(ServoPosition p) {
  return p == SERVO_OPEN ? "OPEN" : "CLOSED";
}
