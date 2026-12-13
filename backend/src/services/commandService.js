const crypto = require('crypto');
const config = require('../config');
const stateService = require('./stateService');
const historyService = require('./historyService');

function randomId() {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function applyLocal(action, body = {}) {
  if (action === 'SET_MODE_MANUAL') {
    stateService.updateMode({ mode: 'MANUAL' });
    stateService.state.status.mode = 'MANUAL';
  }
  if (action === 'SET_MODE_AUTOMATIC') {
    stateService.updateMode({ mode: 'AUTOMATIC' });
    stateService.state.status.mode = 'AUTOMATIC';
    // Auto: OPEN when safe; CLOSED only while emergency (ESP enforces the same)
    const emergency = stateService.isEmergencyActive();
    stateService.updateServo({
      position: emergency ? 'CLOSED' : 'OPEN',
      angle: emergency ? 0 : 180,
      demoOnly: true,
      emergencyOverride: emergency,
      ts: Math.floor(Date.now() / 1000),
    });
    stateService.state.status.servo = emergency ? 'CLOSED' : 'OPEN';
  }
  if (action === 'SERVO_CLOSE') {
    stateService.updateServo({
      position: 'CLOSED',
      angle: 0,
      demoOnly: true,
      emergencyOverride: stateService.isEmergencyActive(),
      ts: Math.floor(Date.now() / 1000),
    });
    stateService.state.status.servo = 'CLOSED';
  }
  if (action === 'SERVO_OPEN') {
    stateService.updateServo({
      position: 'OPEN',
      angle: 180,
      demoOnly: true,
      emergencyOverride: false,
      ts: Math.floor(Date.now() / 1000),
    });
    stateService.state.status.servo = 'OPEN';
  }
  if (action === 'SAFETY_RESET') {
    stateService.state.status.emergency = false;
    stateService.state.status.gasLeak = false;
    stateService.state.status.flame = false;
    stateService.state.status.warning = false;
    stateService.state.status.smokeHigh = false;
    stateService.state.status.gasHigh = false;
    stateService.state.status.condition = 'NORMAL';
    stateService.state.servo.emergencyOverride = false;
    stateService.state.sensors.flame = {
      ...stateService.state.sensors.flame,
      detected: false,
    };
  }
  if (action === 'SET_THRESHOLDS' || action === 'SET_CALIBRATION') {
    stateService.updateCalibration({
      mq2Warn: body.mq2Warn,
      mq2Alarm: body.mq2Alarm,
      mq6Warn: body.mq6Warn,
      mq6Alarm: body.mq6Alarm,
      buzzerHz: body.buzzerHz,
    });
  }
}

/**
 * Process authorized demo-servo / mode / calibration commands.
 * Emergency rejection is enforced here AND on ESP32.
 * If MQTT is offline, safe commands still apply locally so the dashboard works for demos.
 */
function processCommand(mqttPublish, body = {}) {
  const action = String(body.action || '').toUpperCase();
  const source = body.source || 'dashboard';
  const requestId = body.requestId || randomId();

  const allowed = new Set([
    'SERVO_OPEN',
    'SERVO_CLOSE',
    'SET_MODE_AUTOMATIC',
    'SET_MODE_MANUAL',
    'SAFETY_RESET',
    'SET_THRESHOLDS',
    'SET_CALIBRATION',
    'TEST_BUZZER',
  ]);

  if (!allowed.has(action)) {
    const result = {
      accepted: false,
      reason: 'Unknown action',
      action,
      requestId,
    };
    historyService.insertCommand({
      action,
      source,
      accepted: false,
      reason: result.reason,
      payload: body,
    });
    return result;
  }

  if (action === 'SERVO_OPEN' && stateService.isEmergencyActive()) {
    const result = {
      accepted: false,
      reason: 'Emergency active',
      action,
      requestId,
    };
    historyService.insertCommand({
      action,
      source,
      accepted: false,
      reason: result.reason,
      payload: body,
    });
    return result;
  }

  // Open and Close are Manual-only (Auto mode = ESP32 safety only)
  if ((action === 'SERVO_OPEN' || action === 'SERVO_CLOSE') &&
      stateService.state.mode !== 'MANUAL') {
    const result = {
      accepted: false,
      reason: 'Switch to Manual mode to use Open/Close',
      action,
      requestId,
    };
    historyService.insertCommand({
      action,
      source,
      accepted: false,
      reason: result.reason,
      payload: body,
    });
    return result;
  }

  // SAFETY_RESET: only hard-block if flame is actively detected right now.
  // Latched gasLeak/emergency flags must NOT block Reset — ESP32 verifies MQ levels.
  if (action === 'SAFETY_RESET') {
    const flameNow = Boolean(stateService.state.sensors?.flame?.detected);
    if (flameNow) {
      const result = {
        accepted: false,
        reason: 'Flame still detected — Reset blocked',
        action,
        requestId,
      };
      historyService.insertCommand({
        action,
        source,
        accepted: false,
        reason: result.reason,
        payload: body,
      });
      return result;
    }
  }

  const cal = stateService.state.calibration || {};
  const payload = {
    action,
    source,
    requestId,
    ts: Math.floor(Date.now() / 1000),
  };

  if (action === 'SET_THRESHOLDS' || action === 'SET_CALIBRATION') {
    payload.mq2Warn = clampInt(body.mq2Warn, 50, 4000, cal.mq2Warn ?? 1400);
    payload.mq2Alarm = clampInt(body.mq2Alarm, 50, 4000, cal.mq2Alarm ?? 2200);
    payload.mq6Warn = clampInt(body.mq6Warn, 50, 4000, cal.mq6Warn ?? 1400);
    payload.mq6Alarm = clampInt(body.mq6Alarm, 50, 4000, cal.mq6Alarm ?? 2200);
    payload.buzzerHz = clampInt(body.buzzerHz, 500, 6000, cal.buzzerHz ?? 3000);
    if (payload.mq2Alarm < payload.mq2Warn + 50) payload.mq2Alarm = payload.mq2Warn + 50;
    if (payload.mq6Alarm < payload.mq6Warn + 50) payload.mq6Alarm = payload.mq6Warn + 50;
  }

  // Always try MQTT first so ESP32 clears its latch / applies calibration
  const published = mqttPublish(config.topics.command, payload, { qos: 1, retain: false });

  applyLocal(action, payload);

  if (!published) {
    const result = {
      accepted: true,
      reason: 'Applied locally (MQTT offline)',
      action,
      requestId,
      offline: true,
      payload,
    };
    historyService.insertCommand({
      action,
      source,
      accepted: true,
      reason: result.reason,
      payload,
    });
    return result;
  }

  historyService.insertCommand({
    action,
    source,
    accepted: true,
    reason:
      action === 'SET_THRESHOLDS' || action === 'SET_CALIBRATION'
        ? 'Thresholds forwarded to ESP32'
        : 'Forwarded to ESP32',
    payload,
  });

  return {
    accepted: true,
    reason:
      action === 'SET_THRESHOLDS' || action === 'SET_CALIBRATION'
        ? 'Thresholds forwarded to ESP32'
        : 'Forwarded to ESP32',
    action,
    requestId,
    payload,
  };
}

module.exports = { processCommand };
