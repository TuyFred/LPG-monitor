/**
 * Smart IoT Gas Leakage Detection and Fire Prevention System
 * ESP32 firmware — local safety first, MQTT telemetry second.
 *
 * SAFETY:
 * - Servo controls a DEMONSTRATION regulator model only.
 * - Never connect this servo to a live LPG regulator/valve.
 * - MQ ADC values are relative indicators, not certified ppm.
 * - Emergency logic runs locally even if Wi-Fi/MQTT are down.
 *
 * Libraries (Arduino Library Manager):
 * - PubSubClient by Nick O'Leary
 * - ArduinoJson by Benoit Blanchon
 * - ESP32Servo (or ServoESP32) matching your board package
 *
 * Open this FOLDER in Arduino IDE (must include config.h).
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>
#include "config.h"

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------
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

// -----------------------------------------------------------------------------
// Globals
// -----------------------------------------------------------------------------
Servo demoServo;
WiFiClientSecure wifiSecure;
WiFiClient wifiPlain;
PubSubClient mqttClient;

OperatingMode operatingMode = MODE_AUTOMATIC;
SafetyCondition condition = COND_WARMUP;
ServoPosition servoPosition = SERVO_CLOSED;

bool emergencyLatched = false;
bool gasLeakActive = false;
bool flameActive = false;
bool warningActive = false;
bool sensorFault = false;
bool mqttConnected = false;

int mq2Raw = 0;
int mq6Raw = 0;
float mq2Level = 0.0f;
float mq6Level = 0.0f;
bool mq2Valid = false;
bool mq6Valid = false;

unsigned long bootMs = 0;
unsigned long lastSampleMs = 0;
unsigned long lastPublishMs = 0;
unsigned long lastHeartbeatMs = 0;
unsigned long buzzerStartMs = 0;
bool buzzerActive = false;
bool prevCritical = false;

unsigned long resetBtnPressStart = 0;
bool resetBtnArmed = false;

// -----------------------------------------------------------------------------
// Forward declarations
// -----------------------------------------------------------------------------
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
const char* conditionToString(SafetyCondition c);
const char* modeToString(OperatingMode m);
const char* servoToString(ServoPosition p);

// -----------------------------------------------------------------------------
// Setup
// -----------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println(F("=== Smart Gas Safety Demo (ESP32) ==="));
  Serial.println(F("DEMO SERVO ONLY — never control a live LPG regulator."));

  bootMs = millis();
  setupPins();
  setupServoSafeClosed();  // Safe default on startup / power restore

  // Green = Wi-Fi later; red/buzzer off at boot
  // Blue power LED is wired to 3.3V/GND only (no GPIO)
  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  setupWiFi();
  setupMqtt();

  Serial.println(F("Entering sensor warm-up. Alarms deferred until warm-up ends."));
}

// -----------------------------------------------------------------------------
// Loop — local safety always runs; MQTT is best-effort
// -----------------------------------------------------------------------------
void loop() {
  // Maintain network (non-blocking style reconnects)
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
  }

  if (now - lastHeartbeatMs >= HEARTBEAT_MS) {
    lastHeartbeatMs = now;
    publishDeviceHeartbeat();
  }
}

// -----------------------------------------------------------------------------
// Hardware setup
// -----------------------------------------------------------------------------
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

// -----------------------------------------------------------------------------
// Wi-Fi / MQTT
// -----------------------------------------------------------------------------
void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print(F("Connecting Wi-Fi"));
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000UL) {
    delay(400);
    Serial.print('.');
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("Wi-Fi OK: "));
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(F("Wi-Fi failed — local safety continues offline."));
  }
}

void setupMqtt() {
#if MQTT_USE_TLS
  wifiSecure.setInsecure();  // Demo convenience; pin CA in production
  mqttClient.setClient(wifiSecure);
#else
  mqttClient.setClient(wifiPlain);
#endif
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);
}

void reconnectMqtt() {
  static unsigned long lastAttempt = 0;
  if (millis() - lastAttempt < 5000UL) return;
  lastAttempt = millis();

  if (WiFi.status() != WL_CONNECTED) return;

  Serial.print(F("MQTT connecting... "));
  bool ok;
  if (strlen(MQTT_USER) > 0) {
    ok = mqttClient.connect(MQTT_CLIENT_ID, MQTT_USER, MQTT_PASSWORD);
  } else {
    ok = mqttClient.connect(MQTT_CLIENT_ID);
  }

  if (ok) {
    Serial.println(F("OK"));
    mqttConnected = true;
    mqttClient.subscribe(TOPIC_COMMAND, 1);
    mqttClient.subscribe(TOPIC_MODE, 1);
    publishDeviceHeartbeat();
    publishTelemetry(true);
  } else {
    mqttConnected = false;
    Serial.print(F("failed, rc="));
    Serial.println(mqttClient.state());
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
    // Allow plain text mode topic as well as JSON commands
    String upper = msg;
    upper.trim();
    upper.toUpperCase();
    if (upper.indexOf("MANUAL") >= 0) {
      operatingMode = MODE_MANUAL;
    } else if (upper.indexOf("AUTOMATIC") >= 0 || upper.indexOf("AUTO") >= 0) {
      operatingMode = MODE_AUTOMATIC;
      if (!emergencyLatched) {
        setDemoServo(SERVO_CLOSED);  // Auto prefers closed unless explicitly opened before alarm
      }
    }
    publishTelemetry(true);
  }
}

// -----------------------------------------------------------------------------
// Sensors
// -----------------------------------------------------------------------------
bool isAdcValid(int raw) {
  return raw >= MQ_ADC_MIN_VALID && raw <= MQ_ADC_MAX_VALID;
}

float normalizeAdc(int raw) {
  // Relative 0..1 indicator for dashboard graphs only
  float n = (float)raw / 4095.0f;
  if (n < 0.0f) n = 0.0f;
  if (n > 1.0f) n = 1.0f;
  return n;
}

void sampleSensors() {
  mq2Raw = analogRead(PIN_MQ2);
  mq6Raw = analogRead(PIN_MQ6);
  mq2Valid = isAdcValid(mq2Raw);
  mq6Valid = isAdcValid(mq6Raw);
  mq2Level = normalizeAdc(mq2Raw);
  mq6Level = normalizeAdc(mq6Raw);

  int flameReading = digitalRead(PIN_FLAME);
#if FLAME_ACTIVE_LOW
  flameActive = (flameReading == LOW);
#else
  flameActive = (flameReading == HIGH);
#endif

  sensorFault = !(mq2Valid && mq6Valid);
}

bool inWarmup() {
  return (millis() - bootMs) < SENSOR_WARMUP_MS;
}

void evaluateSafety() {
  if (inWarmup()) {
    condition = COND_WARMUP;
    warningActive = false;
    gasLeakActive = false;
    // Still detect obvious flame during warm-up as critical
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
    // Do not claim a gas concentration; keep demo servo closed as precaution
    setDemoServo(SERVO_CLOSED);
    return;
  }

  bool gasWarn = (mq2Raw >= MQ2_WARN_THRESHOLD) || (mq6Raw >= MQ6_WARN_THRESHOLD);
  bool gasAlarm = (mq2Raw >= MQ2_ALARM_THRESHOLD) || (mq6Raw >= MQ6_ALARM_THRESHOLD);

  // Flame is always critical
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

  // Emergency latch remains until deliberate SAFETY_RESET while sensors are safe
  if (emergencyLatched) {
    // Keep closed forever until reset — never auto-reopen
    setDemoServo(SERVO_CLOSED);
    if (condition != COND_FIRE && condition != COND_GAS_LEAK) {
      // Keep last critical type visually; stay in gas leak state if latched from gas
      if (condition != COND_GAS_LEAK && condition != COND_FIRE) {
        condition = COND_GAS_LEAK;
      }
    }
    gasLeakActive = true;
    return;
  }

  if (gasWarn) {
    condition = COND_WARNING;
    warningActive = true;
    gasLeakActive = false;
    // Automatic mode: prefer closed when warning
    if (operatingMode == MODE_AUTOMATIC) {
      setDemoServo(SERVO_CLOSED);
    }
    return;
  }

  condition = COND_NORMAL;
  warningActive = false;
  gasLeakActive = false;

  // AUTOMATIC: always keep servo CLOSED when safe; danger paths already force CLOSED.
  // MANUAL: leave position alone here (user OPEN/CLOSE), unless emergency above forced CLOSED.
  if (operatingMode == MODE_AUTOMATIC) {
    setDemoServo(SERVO_CLOSED);
  }
}

void applyActuators() {
  bool critical = emergencyLatched || condition == COND_FIRE || condition == COND_GAS_LEAK;
  bool event = critical || warningActive || condition == COND_SENSOR_FAULT;

  // Green LED = Wi-Fi connected
  digitalWrite(PIN_LED_GREEN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);

  // Red LED = something happened (alarm / warning / fault)
  digitalWrite(PIN_LED_RED, event ? HIGH : LOW);

  // Buzzer: sound once for 5 seconds when a critical alarm starts, then stop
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
  // BOOT button (GPIO0): hold ~2s when safe to clear latch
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
      // Wait for release
      while (digitalRead(PIN_RESET_BTN) == LOW) {
        delay(20);
      }
    }
  } else {
    resetBtnArmed = false;
  }
}

// -----------------------------------------------------------------------------
// Commands from dashboard / backend
// -----------------------------------------------------------------------------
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
    // OPEN/CLOSE buttons only work in MANUAL mode.
    // AUTOMATIC mode moves the servo itself when sensors detect danger.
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

    // SERVO_OPEN — never during emergency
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

// -----------------------------------------------------------------------------
// MQTT publish helpers
// -----------------------------------------------------------------------------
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
  doc["id"] = MQTT_CLIENT_ID;
  doc["online"] = true;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptimeSec"] = (millis() - bootMs) / 1000UL;
  doc["warmup"] = inWarmup();
  doc["firmware"] = "1.0.0";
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
