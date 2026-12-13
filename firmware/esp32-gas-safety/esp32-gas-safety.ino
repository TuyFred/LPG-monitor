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
 *
 * Servo uses native ESP32 LEDC (no ESP32Servo) — works with Arduino-ESP32 3.x.
 * Open this FOLDER in Arduino IDE, select ESP32 board, upload to COM port.
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>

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

// Flame D0 polarity:
//  -1 = auto-learn idle level during warm-up (recommended)
//   1 = flame when pin LOW
//   0 = flame when pin HIGH
#define FLAME_ACTIVE_LOW -1
// Require N consecutive samples before latching flame
#define FLAME_CONFIRM_SAMPLES 2

// Buzzer: PWM tone in Hz (ESP32 Arduino Core 3.x pin API: ledcAttach / ledcWrite).
// If silent: check GPIO19↔buzzer SIG, shared GND, module VCC. Dashboard can TEST_BUZZER.
#define BUZZER_LEDC_RES 10
#define BUZZER_TONE_DEFAULT 3000
#define BUZZER_TONE_HI_DEFAULT 3800
#define BUZZER_DUTY 700   // ~70% of 10-bit — louder

// Defaults — live values are runtime + saved in NVS; change from dashboard Device page
#define MQ2_WARN_DEFAULT 1400
#define MQ2_ALARM_DEFAULT 2200
#define MQ6_WARN_DEFAULT 1400
#define MQ6_ALARM_DEFAULT 2200
#define MQ_MIN_THRESHOLD 50
#define MQ_MAX_THRESHOLD 4000

#define SENSOR_WARMUP_MS 10000UL
#define SAMPLE_INTERVAL_MS 400UL
#define PUBLISH_INTERVAL_MS 2000UL   // live dashboard refresh every 2 seconds
#define HEARTBEAT_MS 10000UL
#define BUZZER_DURATION_MS 12000UL
#define MQTT_RETRY_MS 8000UL
// After hazard is gone, stay safe this long → clear RED and resume NORMAL
#define CLEAR_SAFE_MS 8000UL

// Demo servo on GPIO18 via LEDC @ 50 Hz (SG90-compatible pulse widths)
// If motion is reversed, set SERVO_REVERSE 1
#define SERVO_REVERSE 0
#define SERVO_ANGLE_CLOSED 0
#define SERVO_ANGLE_OPEN 180
#define SERVO_US_CLOSED 1000
#define SERVO_US_OPEN 2000
#define SERVO_PWM_HZ 50
#define SERVO_LEDC_RES 14
#define SERVO_PERIOD_US 20000UL

// AUTO: servo OPEN while safe → CLOSED on detect → OPEN again when clear
// MANUAL: servo moves ONLY from dashboard Open/Close (no auto move)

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

WiFiClient wifiPlain;
bool servoPwmReady = false;
PubSubClient mqttClient(wifiPlain);
Preferences prefs;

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
bool buzzerHardwareOk = true;
bool buzzerPwmReady = false;
// Auto flame polarity: idleLevel = pin level with NO flame; flame = opposite
int8_t flameActiveLow = (FLAME_ACTIVE_LOW < 0) ? 1 : (FLAME_ACTIVE_LOW ? 1 : 0);
bool flamePolarityReady = (FLAME_ACTIVE_LOW >= 0);
uint16_t flameIdleHighCount = 0;
uint16_t flameIdleLowCount = 0;
int flamePinLevel = HIGH;

// Live detection levels (editable from dashboard → SET_THRESHOLDS)
int thrMq2Warn = MQ2_WARN_DEFAULT;
int thrMq2Alarm = MQ2_ALARM_DEFAULT;
int thrMq6Warn = MQ6_WARN_DEFAULT;
int thrMq6Alarm = MQ6_ALARM_DEFAULT;
int buzzerToneHz = BUZZER_TONE_DEFAULT;
int buzzerToneHiHz = BUZZER_TONE_HI_DEFAULT;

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
unsigned long safeSinceMs = 0;
bool smokeHigh = false;
bool gasHigh = false;
SafetyCondition prevCondition = COND_WARMUP;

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
void ensureServoAttached();
void writeServoAngle(int angle);
void setDemoServo(ServoPosition pos);
void forceServoClosed(const char* reason);
void closeServoOnDetect(const char* reason);
void openServoIfAutoSafe(const char* reason);
void loadCalibration();
void saveCalibration();
bool applyThresholds(int w2, int a2, int w6, int a6, int toneHz);
void buzzerSetupPwm();
void buzzerToneAt(uint16_t hz);
void buzzerWrite(bool on);
void buzzerStartAlarm();
void buzzerStop();
void buzzerBitBangBurst(uint16_t hz, unsigned long ms);
void actuatorSelfTest();
void processCommand(const String& json);
bool sensorsAreSafeForReset();
bool inWarmup();
int clampThreshold(int v);
const char* conditionToString(SafetyCondition c);
const char* modeToString(OperatingMode m);
const char* servoToString(ServoPosition p);

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println(F("=== Smart Gas Safety Demo (ESP32) ==="));
  Serial.println(F("DEMO SERVO ONLY — never control a live LPG regulator."));
  Serial.println(F("AUTO: servo OPEN when safe, CLOSED on detect + loud buzzer"));
  Serial.println(F("Calibration: edit MQ warn/alarm from dashboard Device page"));

  bootMs = millis();
  setupPins();
  loadCalibration();
  buzzerSetupPwm();
  setupServoSafeClosed();
  actuatorSelfTest();

  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
  buzzerStop();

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
    Serial.print(F("MQ2(smoke)="));
    Serial.print(mq2Raw);
    Serial.print(F(" MQ6(gas)="));
    Serial.print(mq6Raw);
    Serial.print(F(" fire="));
    Serial.print(flameActive ? 1 : 0);
    Serial.print(F(" pin="));
    Serial.print(flamePinLevel);
    Serial.print(F(" pol="));
    Serial.print(flameActiveLow ? F("LOW") : F("HIGH"));
    Serial.print(F(" servo="));
    Serial.print(servoToString(servoPosition));
    Serial.print(F(" cond="));
    Serial.print(conditionToString(condition));
    Serial.print(F(" red="));
    Serial.print(emergencyLatched ? 1 : 0);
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
  // Keep weak pull-up so a disconnected DO does not float and fake "fire"
  pinMode(PIN_FLAME, INPUT_PULLUP);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_RESET_BTN, INPUT_PULLUP);

  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
}

int clampThreshold(int v) {
  if (v < MQ_MIN_THRESHOLD) return MQ_MIN_THRESHOLD;
  if (v > MQ_MAX_THRESHOLD) return MQ_MAX_THRESHOLD;
  return v;
}

void loadCalibration() {
  prefs.begin("lpg-cal", true);
  thrMq2Warn = clampThreshold(prefs.getInt("mq2w", MQ2_WARN_DEFAULT));
  thrMq2Alarm = clampThreshold(prefs.getInt("mq2a", MQ2_ALARM_DEFAULT));
  thrMq6Warn = clampThreshold(prefs.getInt("mq6w", MQ6_WARN_DEFAULT));
  thrMq6Alarm = clampThreshold(prefs.getInt("mq6a", MQ6_ALARM_DEFAULT));
  buzzerToneHz = prefs.getInt("bzhz", BUZZER_TONE_DEFAULT);
  prefs.end();
  if (buzzerToneHz < 500) buzzerToneHz = BUZZER_TONE_DEFAULT;
  if (buzzerToneHz > 6000) buzzerToneHz = 6000;
  buzzerToneHiHz = buzzerToneHz + 800;
  if (thrMq2Alarm < thrMq2Warn + 50) thrMq2Alarm = thrMq2Warn + 50;
  if (thrMq6Alarm < thrMq6Warn + 50) thrMq6Alarm = thrMq6Warn + 50;
  Serial.print(F("CAL loaded MQ2 warn/alarm="));
  Serial.print(thrMq2Warn);
  Serial.print('/');
  Serial.print(thrMq2Alarm);
  Serial.print(F(" MQ6="));
  Serial.print(thrMq6Warn);
  Serial.print('/');
  Serial.print(thrMq6Alarm);
  Serial.print(F(" buzzerHz="));
  Serial.println(buzzerToneHz);
}

void saveCalibration() {
  prefs.begin("lpg-cal", false);
  prefs.putInt("mq2w", thrMq2Warn);
  prefs.putInt("mq2a", thrMq2Alarm);
  prefs.putInt("mq6w", thrMq6Warn);
  prefs.putInt("mq6a", thrMq6Alarm);
  prefs.putInt("bzhz", buzzerToneHz);
  prefs.end();
  Serial.println(F("CAL saved to flash (NVS)"));
}

bool applyThresholds(int w2, int a2, int w6, int a6, int toneHz) {
  thrMq2Warn = clampThreshold(w2);
  thrMq2Alarm = clampThreshold(a2);
  thrMq6Warn = clampThreshold(w6);
  thrMq6Alarm = clampThreshold(a6);
  if (thrMq2Alarm < thrMq2Warn + 50) thrMq2Alarm = thrMq2Warn + 50;
  if (thrMq6Alarm < thrMq6Warn + 50) thrMq6Alarm = thrMq6Warn + 50;
  if (toneHz >= 500 && toneHz <= 6000) {
    buzzerToneHz = toneHz;
    buzzerToneHiHz = buzzerToneHz + 800;
  }
  saveCalibration();
  return true;
}

void buzzerSetupPwm() {
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  // ESP32 Arduino Core 3.x: ledcAttach(pin, freq, resolution) — no ledcSetup/ledcAttachPin
  ledcAttach(PIN_BUZZER, buzzerToneHz, BUZZER_LEDC_RES);
  ledcWrite(PIN_BUZZER, 0);
  buzzerPwmReady = true;
  buzzerHardwareOk = true;
}

void buzzerBitBangBurst(uint16_t hz, unsigned long ms) {
  if (hz < 200) hz = 200;
  unsigned long halfUs = 500000UL / hz;
  if (halfUs < 80) halfUs = 80;
  unsigned long endMs = millis() + ms;
  // Detach PWM briefly so GPIO bit-bang works on stubborn modules
  if (buzzerPwmReady) {
    ledcWrite(PIN_BUZZER, 0);
    ledcDetach(PIN_BUZZER);
  }
  pinMode(PIN_BUZZER, OUTPUT);
  while (millis() < endMs) {
    digitalWrite(PIN_BUZZER, HIGH);
    delayMicroseconds(halfUs);
    digitalWrite(PIN_BUZZER, LOW);
    delayMicroseconds(halfUs);
  }
  if (buzzerPwmReady) {
    ledcAttach(PIN_BUZZER, buzzerToneHz, BUZZER_LEDC_RES);
    ledcWrite(PIN_BUZZER, 0);
  }
  // Buzzer LEDC detach can kill servo PWM — reclaim GPIO18
  ensureServoAttached();
  writeServoAngle(servoPosition == SERVO_OPEN ? SERVO_ANGLE_OPEN : SERVO_ANGLE_CLOSED);
}

void buzzerToneAt(uint16_t hz) {
  if (!buzzerPwmReady) {
    pinMode(PIN_BUZZER, OUTPUT);
    digitalWrite(PIN_BUZZER, hz > 0 ? HIGH : LOW);
    return;
  }
  if (hz == 0) {
    ledcWriteTone(PIN_BUZZER, 0);
    ledcWrite(PIN_BUZZER, 0);
    return;
  }
  // Core 3.x: WriteTone sets freq + ~50% duty on the pin
  ledcWriteTone(PIN_BUZZER, hz);
  ledcWrite(PIN_BUZZER, BUZZER_DUTY);
}

void buzzerWrite(bool on) {
  if (on) buzzerToneAt((uint16_t)buzzerToneHz);
  else buzzerToneAt(0);
}

void buzzerStop() {
  buzzerActive = false;
  buzzerWrite(false);
}

void buzzerStartAlarm() {
  buzzerStartMs = millis();
  buzzerActive = true;
  buzzerToneAt((uint16_t)buzzerToneHiHz);
  Serial.print(F("BUZZER ON siren Hz="));
  Serial.println(buzzerToneHz);
}

void ensureServoAttached() {
  // Native LEDC @ 50 Hz on GPIO18 (reliable on Arduino-ESP32 3.x)
  ledcAttach(PIN_SERVO, SERVO_PWM_HZ, SERVO_LEDC_RES);
  servoPwmReady = true;
}

void writeServoUs(int us) {
  if (!servoPwmReady) ensureServoAttached();
  if (us < 500) us = 500;
  if (us > 2500) us = 2500;
  const uint32_t maxDuty = (1UL << SERVO_LEDC_RES) - 1UL;
  uint32_t duty = (uint32_t)(((uint64_t)us * maxDuty) / SERVO_PERIOD_US);
  ledcWrite(PIN_SERVO, duty);
}

void writeServoAngle(int angle) {
  if (angle < 0) angle = 0;
  if (angle > 180) angle = 180;
#if SERVO_REVERSE
  angle = 180 - angle;
#endif
  int us = SERVO_US_CLOSED + (int)((long)(SERVO_US_OPEN - SERVO_US_CLOSED) * angle / 180L);
  writeServoUs(us);
}

void setupServoSafeClosed() {
  pinMode(PIN_SERVO, OUTPUT);
  ensureServoAttached();
  forceServoClosed("boot safe default");
}

void setDemoServo(ServoPosition pos) {
  ensureServoAttached();
  servoPosition = pos;
  int angle = (pos == SERVO_OPEN) ? SERVO_ANGLE_OPEN : SERVO_ANGLE_CLOSED;
  int us = (pos == SERVO_OPEN) ? SERVO_US_OPEN : SERVO_US_CLOSED;
  writeServoAngle(angle);
  delay(80);
  writeServoAngle(angle);
  Serial.print(F("SERVO -> "));
  Serial.print(servoToString(pos));
  Serial.print(F(" angle="));
  Serial.print(angle);
  Serial.print(F(" us="));
  Serial.println(us);
}

void forceServoClosed(const char* reason) {
  ensureServoAttached();
  servoPosition = SERVO_CLOSED;
  writeServoAngle(SERVO_ANGLE_CLOSED);
  delay(80);
  writeServoAngle(SERVO_ANGLE_CLOSED);
  Serial.print(F("SERVO FORCED CLOSED — "));
  Serial.println(reason);
}

void openServoIfAutoSafe(const char* reason) {
  if (operatingMode != MODE_AUTOMATIC) return;
  if (emergencyLatched || flameActive) return;
  if (condition == COND_FIRE || condition == COND_GAS_LEAK || condition == COND_WARNING) return;
  if (inWarmup()) return;
  if (servoPosition == SERVO_OPEN) {
    writeServoAngle(SERVO_ANGLE_OPEN);
    return;
  }
  setDemoServo(SERVO_OPEN);
  Serial.print(F("AUTO OPEN (safe) — "));
  Serial.println(reason);
}

void closeServoOnDetect(const char* reason) {
  if (operatingMode != MODE_AUTOMATIC) return;
  if (servoPosition != SERVO_CLOSED) {
    forceServoClosed(reason);
  } else {
    writeServoAngle(SERVO_ANGLE_CLOSED);
  }
}

void actuatorSelfTest() {
  Serial.println(F("Self-test: buzzer..."));
  digitalWrite(PIN_LED_RED, HIGH);
  buzzerToneAt((uint16_t)buzzerToneHz);
  delay(250);
  buzzerToneAt(0);
  digitalWrite(PIN_LED_RED, LOW);

  Serial.println(F("Self-test: servo sweep CLOSED → OPEN → CLOSED"));
  ensureServoAttached();
  for (int a = 0; a <= 180; a += 30) {
    writeServoAngle(a);
    delay(120);
  }
  delay(400);
  for (int a = 180; a >= 0; a -= 30) {
    writeServoAngle(a);
    delay(120);
  }
  forceServoClosed("self-test done");
  Serial.println(F("Servo: SIG=GPIO18, VCC=5V (external), GND common with ESP32."));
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
      openServoIfAutoSafe("mode topic → AUTO");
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
  // Stronger average so MQ-2 (smoke) + MQ-6 (gas) stay stable
  long sum2 = 0;
  long sum6 = 0;
  for (int i = 0; i < 8; i++) {
    sum2 += analogRead(PIN_MQ2);
    sum6 += analogRead(PIN_MQ6);
    delay(2);
  }
  mq2Raw = (int)(sum2 / 8);
  mq6Raw = (int)(sum6 / 8);
  mq2Level = normalizeAdc(mq2Raw);
  mq6Level = normalizeAdc(mq6Raw);

  // After warm-up: stuck 0 / rail often means wiring / sensor power fault
  mq2Valid = inWarmup() || (mq2Raw > 20 && mq2Raw < 4090);
  mq6Valid = inWarmup() || (mq6Raw > 20 && mq6Raw < 4090);
  sensorFault = !inWarmup() && (!mq2Valid || !mq6Valid);

  smokeHigh = mq2Raw >= thrMq2Alarm;
  gasHigh = mq6Raw >= thrMq6Alarm;

  flamePinLevel = digitalRead(PIN_FLAME);

  // Learn idle polarity during warm-up (no flame held near sensor)
  if (!flamePolarityReady && inWarmup()) {
    if (flamePinLevel == HIGH) flameIdleHighCount++;
    else flameIdleLowCount++;
    // After enough samples, idle = majority; flame = opposite of idle
    if ((flameIdleHighCount + flameIdleLowCount) >= 12) {
      bool idleIsHigh = flameIdleHighCount >= flameIdleLowCount;
      flameActiveLow = idleIsHigh ? 1 : 0;  // flame when opposite of idle
      flamePolarityReady = true;
      Serial.print(F("Flame polarity auto: idle="));
      Serial.print(idleIsHigh ? F("HIGH") : F("LOW"));
      Serial.print(F(" → flame when pin "));
      Serial.println(flameActiveLow ? F("LOW") : F("HIGH"));
    }
  }

  if (flameActiveLow) {
    flameRaw = (flamePinLevel == LOW);
  } else {
    flameRaw = (flamePinLevel == HIGH);
  }

  if (flameRaw) {
    if (flameHitCount < 255) flameHitCount++;
  } else {
    // Decay quickly so clear recovers fast, but keep 1-sample memory
    if (flameHitCount > 0) flameHitCount--;
  }
  flameActive = (flameHitCount >= FLAME_CONFIRM_SAMPLES);
}

bool inWarmup() {
  return (millis() - bootMs) < SENSOR_WARMUP_MS;
}

bool environmentIsSafe() {
  if (flameActive) return false;
  if (mq2Raw >= thrMq2Warn) return false;
  if (mq6Raw >= thrMq6Warn) return false;
  return true;
}

void clearEmergencyToNormal(const char* why) {
  emergencyLatched = false;
  gasLeakActive = false;
  warningActive = false;
  smokeHigh = false;
  gasHigh = false;
  condition = COND_NORMAL;
  buzzerStop();
  prevCritical = false;
  digitalWrite(PIN_LED_RED, LOW);
  safeSinceMs = 0;
  Serial.print(F("CLEARED → NORMAL — "));
  Serial.println(why);
  publishAlarm("CLEAR", "INFO", why);
  publishTelemetry(true);
}

void evaluateSafety() {
  if (inWarmup()) {
    condition = COND_WARMUP;
    warningActive = false;
    gasLeakActive = false;
    safeSinceMs = 0;
    // Still react to real fire during warm-up
    if (flameActive) {
      condition = COND_FIRE;
      emergencyLatched = true;
      closeServoOnDetect("FIRE during warm-up");
      publishAlarm("FIRE", "CRITICAL", "Flame detected during warm-up — servo CLOSED");
    }
    return;
  }

  // If auto polarity never finished, finish it now from idle majority
  if (!flamePolarityReady) {
    bool idleIsHigh = flameIdleHighCount >= flameIdleLowCount;
    flameActiveLow = idleIsHigh ? 1 : 0;
    flamePolarityReady = true;
    // Re-evaluate flame with learned polarity
    flameRaw = flameActiveLow ? (flamePinLevel == LOW) : (flamePinLevel == HIGH);
    flameActive = flameRaw;
  }

  const bool smokeWarn = mq2Raw >= thrMq2Warn;
  const bool gasWarn = mq6Raw >= thrMq6Warn;
  const bool smokeAlarm = mq2Raw >= thrMq2Alarm;
  const bool gasAlarm = mq6Raw >= thrMq6Alarm;
  const bool anyWarn = smokeWarn || gasWarn;
  const bool anyGasCritical = smokeAlarm || gasAlarm;

  // --- FIRE (highest priority) ---
  if (flameActive) {
    safeSinceMs = 0;
    if (!emergencyLatched || condition != COND_FIRE) {
      publishAlarm("FIRE", "CRITICAL", "Flame / fire detected — servo CLOSED");
    }
    condition = COND_FIRE;
    emergencyLatched = true;
    gasLeakActive = anyGasCritical;
    warningActive = false;
    closeServoOnDetect("FIRE detected");
    return;
  }

  // --- HIGH smoke (MQ2) and/or HIGH LPG/gas (MQ6) ---
  if (anyGasCritical) {
    safeSinceMs = 0;
    char msg[120];
    snprintf(
        msg,
        sizeof(msg),
        "High risk MQ2(smoke)=%d MQ6(gas)=%d — servo CLOSED",
        mq2Raw,
        mq6Raw
    );
    if (!emergencyLatched || condition != COND_GAS_LEAK) {
      publishAlarm("GAS_LEAK", "CRITICAL", msg);
    }
    condition = COND_GAS_LEAK;
    emergencyLatched = true;
    gasLeakActive = true;
    warningActive = false;
    closeServoOnDetect(smokeAlarm && gasAlarm ? "smoke+gas HIGH" : (smokeAlarm ? "smoke HIGH" : "gas HIGH"));
    return;
  }

  // --- Hazard gone: wait CLEAR_SAFE_MS then RED off + normal operation ---
  if (emergencyLatched) {
    if (environmentIsSafe()) {
      if (safeSinceMs == 0) safeSinceMs = millis();
      if (millis() - safeSinceMs >= CLEAR_SAFE_MS) {
        // Hazard no longer detected → stop red, resume normal monitoring
        clearEmergencyToNormal("sensors safe — no fire/gas/smoke");
        openServoIfAutoSafe("auto reopen after clear");
        return;
      }
      // Still waiting — keep closed + red while clearing timer runs
      condition = COND_GAS_LEAK;
      closeServoOnDetect("waiting clear timer");
      return;
    }
    // Not safe yet — keep emergency
    safeSinceMs = 0;
    closeServoOnDetect("emergency still active");
    condition = COND_GAS_LEAK;
    gasLeakActive = true;
    return;
  }

  // --- Warning band (elevated but not critical) ---
  if (anyWarn) {
    safeSinceMs = 0;
    condition = COND_WARNING;
    warningActive = true;
    gasLeakActive = false;
    closeServoOnDetect("WARNING smoke/gas rising");
    return;
  }

  // --- Normal: AUTO keeps demo valve OPEN until a hazard closes it ---
  safeSinceMs = 0;
  condition = COND_NORMAL;
  warningActive = false;
  gasLeakActive = false;
  openServoIfAutoSafe("NORMAL idle");
}

void applyActuators() {
  // GREEN : Wi‑Fi
  // RED   : critical (fire / high gas-smoke)
  // BUZZER: loud siren when critical starts
  // SERVO : OPEN only when fully safe; CLOSED on fire / gas / warn
  bool critical =
      emergencyLatched || condition == COND_FIRE || condition == COND_GAS_LEAK || flameActive;
  // Do not use flameRaw here — floating/noise kept servo stuck CLOSED
  bool hazard = critical || condition == COND_WARNING;

  digitalWrite(PIN_LED_GREEN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);
  digitalWrite(PIN_LED_RED, critical ? HIGH : LOW);

  if (critical && !prevCritical) {
    closeServoOnDetect("critical alarm started");
    buzzerStartAlarm();
    publishTelemetry(true);
  }

  // Servo auto move only in AUTOMATIC
  if (operatingMode == MODE_AUTOMATIC) {
    if (hazard) {
      closeServoOnDetect("hazard hold CLOSED");
    } else {
      openServoIfAutoSafe("actuators safe");
    }
  }

  if (!critical) {
    if (buzzerActive) buzzerStop();
  } else if (buzzerActive) {
    unsigned long elapsed = millis() - buzzerStartMs;
    if (elapsed >= BUZZER_DURATION_MS) {
      buzzerStop();
      Serial.println(F("BUZZER OFF (12s). RED on until air is safe again."));
    } else {
      // Alternating siren frequencies — easier to hear than a single soft beep
      unsigned long phase = elapsed % 400UL;
      uint16_t hz = phase < 200UL ? (uint16_t)buzzerToneHz : (uint16_t)buzzerToneHiHz;
      buzzerToneAt(hz);
      // Avoid frequent bit-bang — it steals LEDC from the servo on ESP32 Core 3.x
    }
  }

  // Push live snapshot immediately when condition changes
  if (condition != prevCondition) {
    prevCondition = condition;
    publishTelemetry(true);
  }

  prevCritical = critical;
}

// Reset OK when fire is out and readings are below ALARM (warn band is OK).
// Stricter environmentIsSafe() is still used for auto-clear.
bool sensorsAreSafeForReset() {
  if (inWarmup()) return false;
  if (flameActive) return false;
  if (mq2Raw >= thrMq2Alarm) return false;
  if (mq6Raw >= thrMq6Alarm) return false;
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
        clearEmergencyToNormal("local SAFETY_RESET");
        Serial.println(F("Local SAFETY RESET accepted."));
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
  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, json);
  if (err) {
    Serial.println(F("Bad command JSON"));
    return;
  }

  const char* action = doc["action"] | "";
  String act = String(action);
  act.toUpperCase();

  if (act == "SET_THRESHOLDS" || act == "SET_CALIBRATION") {
    int w2 = doc["mq2Warn"] | thrMq2Warn;
    int a2 = doc["mq2Alarm"] | thrMq2Alarm;
    int w6 = doc["mq6Warn"] | thrMq6Warn;
    int a6 = doc["mq6Alarm"] | thrMq6Alarm;
    int tone = doc["buzzerHz"] | buzzerToneHz;
    applyThresholds(w2, a2, w6, a6, tone);
    char msg[140];
    snprintf(
        msg,
        sizeof(msg),
        "Thresholds saved MQ2 %d/%d MQ6 %d/%d buzzer=%dHz",
        thrMq2Warn,
        thrMq2Alarm,
        thrMq6Warn,
        thrMq6Alarm,
        buzzerToneHz
    );
    publishAlarm("CALIBRATION", "INFO", msg);
    Serial.println(msg);
    publishTelemetry(true);
    return;
  }

  if (act == "TEST_BUZZER") {
    Serial.println(F("TEST_BUZZER from dashboard"));
    digitalWrite(PIN_LED_RED, HIGH);
    buzzerToneAt((uint16_t)buzzerToneHz);
    delay(500);
    buzzerToneAt((uint16_t)buzzerToneHiHz);
    delay(500);
    buzzerToneAt(0);
    buzzerBitBangBurst((uint16_t)buzzerToneHz, 400);
    digitalWrite(PIN_LED_RED, LOW);
    ensureServoAttached();
    publishAlarm("BUZZER_TEST", "INFO", "Buzzer test finished — listen for tone");
    publishTelemetry(true);
    return;
  }

  if (act == "SET_MODE_MANUAL") {
    operatingMode = MODE_MANUAL;
    // Leave servo where it is — user controls Open/Close from now
    Serial.println(F("Mode -> MANUAL (Open/Close from dashboard only)"));
    publishTelemetry(true);
    return;
  }

  if (act == "SET_MODE_AUTOMATIC") {
    operatingMode = MODE_AUTOMATIC;
    if (emergencyLatched || flameActive || condition == COND_WARNING ||
        condition == COND_FIRE || condition == COND_GAS_LEAK) {
      forceServoClosed("AUTO on — hazard present");
    } else if (!inWarmup()) {
      setDemoServo(SERVO_OPEN);
    }
    Serial.println(F("Mode -> AUTOMATIC (OPEN safe / CLOSE on detect)"));
    publishTelemetry(true);
    return;
  }

  if (act == "SAFETY_RESET") {
    if (sensorsAreSafeForReset()) {
      clearEmergencyToNormal("remote SAFETY_RESET");
      Serial.println(F("Remote SAFETY RESET accepted."));
    } else {
      // Still forward clarity to dashboard
      char why[96];
      snprintf(
          why,
          sizeof(why),
          "Reset blocked — MQ2=%d MQ6=%d fire=%d warmup=%d",
          mq2Raw,
          mq6Raw,
          flameActive ? 1 : 0,
          inWarmup() ? 1 : 0
      );
      publishAlarm("RESET_REJECTED", "WARNING", why);
      Serial.println(why);
    }
    return;
  }

  if (act == "SERVO_CLOSE" || act == "SERVO_OPEN") {
    // Dashboard Open/Close always allowed (Manual preferred; Auto may re-move on detect)
    if (operatingMode != MODE_MANUAL) {
      Serial.println(F("Note: Open/Close while AUTO — detect can move servo again"));
    }

    if (act == "SERVO_CLOSE") {
      ensureServoAttached();
      forceServoClosed("dashboard CLOSE");
      publishTelemetry(true);
      return;
    }

    ensureServoAttached();
    setDemoServo(SERVO_OPEN);
    Serial.println(F("SERVO_OPEN (dashboard)"));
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
    StaticJsonDocument<220> doc;
    doc["raw"] = mq2Raw;
    doc["level"] = mq2Level;
    doc["valid"] = mq2Valid;
    doc["high"] = smokeHigh;
    doc["role"] = "smoke";
    doc["unit"] = "adc_relative";
    doc["note"] = "MQ-2 smoke/LPG relative — not certified ppm";
    doc["ts"] = ts;
    publishJson(TOPIC_MQ2, doc, false);
  }

  {
    StaticJsonDocument<220> doc;
    doc["raw"] = mq6Raw;
    doc["level"] = mq6Level;
    doc["valid"] = mq6Valid;
    doc["high"] = gasHigh;
    doc["role"] = "lpg_gas";
    doc["unit"] = "adc_relative";
    doc["note"] = "MQ-6 LPG/propane relative — not certified ppm";
    doc["ts"] = ts;
    publishJson(TOPIC_MQ6, doc, false);
  }

  {
    StaticJsonDocument<192> doc;
    doc["detected"] = flameActive;
    doc["high"] = flameActive;
    doc["raw"] = flameRaw;
    doc["pin"] = flamePinLevel;
    doc["activeLow"] = flameActiveLow ? true : false;
    doc["polarityReady"] = flamePolarityReady;
    doc["role"] = "fire";
    doc["ts"] = ts;
    publishJson(TOPIC_FLAME, doc, false);
  }

  {
    StaticJsonDocument<512> doc;
    doc["condition"] = conditionToString(condition);
    doc["gasLeak"] = gasLeakActive || condition == COND_GAS_LEAK;
    doc["smokeHigh"] = smokeHigh;
    doc["gasHigh"] = gasHigh;
    doc["flame"] = flameActive;
    doc["warning"] = warningActive;
    doc["emergency"] = emergencyLatched;
    doc["sensorFault"] = sensorFault;
    doc["mq2Valid"] = mq2Valid;
    doc["mq6Valid"] = mq6Valid;
    doc["buzzerOk"] = buzzerHardwareOk;
    doc["warmup"] = inWarmup();
    doc["mode"] = modeToString(operatingMode);
    doc["servo"] = servoToString(servoPosition);
    doc["publishMs"] = PUBLISH_INTERVAL_MS;
    doc["mq2Warn"] = thrMq2Warn;
    doc["mq2Alarm"] = thrMq2Alarm;
    doc["mq6Warn"] = thrMq6Warn;
    doc["mq6Alarm"] = thrMq6Alarm;
    doc["buzzerHz"] = buzzerToneHz;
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
  doc["firmware"] = "1.5.0-calibrate";
  doc["mq2Warn"] = thrMq2Warn;
  doc["mq2Alarm"] = thrMq2Alarm;
  doc["mq6Warn"] = thrMq6Warn;
  doc["mq6Alarm"] = thrMq6Alarm;
  doc["buzzerHz"] = buzzerToneHz;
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
