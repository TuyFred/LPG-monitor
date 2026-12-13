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

/**
 * Process authorized demo-servo / mode commands.
 * Emergency rejection is enforced here AND on ESP32.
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

  // Backend gate: never forward OPEN during emergency
  if (action === 'SERVO_OPEN' && stateService.isEmergencyActive()) {
    const result = {
      accepted: false,
      reason: 'Emergency active — OPEN rejected. Demo servo must stay CLOSED.',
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

  if (action === 'SERVO_OPEN' && stateService.state.mode !== 'MANUAL') {
    const result = {
      accepted: false,
      reason: 'OPEN only allowed in MANUAL mode',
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

  const payload = {
    action,
    source,
    requestId,
    ts: Math.floor(Date.now() / 1000),
  };

  const published = mqttPublish(config.topics.command, payload, { qos: 1, retain: false });

  if (!published) {
    const result = {
      accepted: false,
      reason: 'MQTT not connected — command not sent',
      action,
      requestId,
    };
    historyService.insertCommand({
      action,
      source,
      accepted: false,
      reason: result.reason,
      payload,
    });
    return result;
  }

  // Optimistic local mode update for UI responsiveness
  if (action === 'SET_MODE_MANUAL') stateService.updateMode({ mode: 'MANUAL' });
  if (action === 'SET_MODE_AUTOMATIC') stateService.updateMode({ mode: 'AUTOMATIC' });

  historyService.insertCommand({
    action,
    source,
    accepted: true,
    reason: 'Forwarded to ESP32',
    payload,
  });

  return {
    accepted: true,
    reason: 'Forwarded to ESP32 (device has final authority)',
    action,
    requestId,
    payload,
  };
}

module.exports = { processCommand };
