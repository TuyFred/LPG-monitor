const config = require('../config');

/**
 * In-memory live state mirrored from ESP32 MQTT topics.
 * Emergency logic remains on the device; this is for dashboard + command gating.
 */
const state = {
  systemOnline: false,
  mqttConnected: false,
  lastUpdate: null,
  device: {
    online: false,
    id: null,
    ip: null,
    rssi: null,
    uptimeSec: null,
    firmware: null,
    lastHeartbeat: null,
  },
  sensors: {
    mq2: { raw: null, level: null, valid: null, ts: null },
    mq6: { raw: null, level: null, valid: null, ts: null },
    flame: { detected: false, ts: null },
  },
  status: {
    condition: 'UNKNOWN',
    gasLeak: false,
    flame: false,
    warning: false,
    emergency: false,
    sensorFault: false,
    warmup: false,
    mode: 'AUTOMATIC',
    servo: 'CLOSED',
    ts: null,
  },
  servo: {
    position: 'CLOSED',
    angle: 0,
    demoOnly: true,
    emergencyOverride: false,
    ts: null,
  },
  mode: 'AUTOMATIC',
  calibration: {
    mq2Warn: 1400,
    mq2Alarm: 2200,
    mq6Warn: 1400,
    mq6Alarm: 2200,
    buzzerHz: 3000,
    updatedAt: null,
  },
};

function touch() {
  state.lastUpdate = new Date().toISOString();
}

function updateCalibration(payload = {}) {
  const next = { ...state.calibration };
  if (payload.mq2Warn != null) next.mq2Warn = Number(payload.mq2Warn);
  if (payload.mq2Alarm != null) next.mq2Alarm = Number(payload.mq2Alarm);
  if (payload.mq6Warn != null) next.mq6Warn = Number(payload.mq6Warn);
  if (payload.mq6Alarm != null) next.mq6Alarm = Number(payload.mq6Alarm);
  if (payload.buzzerHz != null) next.buzzerHz = Number(payload.buzzerHz);
  next.updatedAt = new Date().toISOString();
  state.calibration = next;
  touch();
}

function setMqttConnected(connected) {
  state.mqttConnected = connected;
  touch();
}

function updateMq2(payload) {
  state.sensors.mq2 = {
    raw: payload.raw ?? null,
    level: payload.level ?? null,
    valid: payload.valid ?? null,
    ts: payload.ts ?? null,
  };
  touch();
}

function updateMq6(payload) {
  state.sensors.mq6 = {
    raw: payload.raw ?? null,
    level: payload.level ?? null,
    valid: payload.valid ?? null,
    ts: payload.ts ?? null,
  };
  touch();
}

function updateFlame(payload) {
  state.sensors.flame = {
    detected: Boolean(payload.detected),
    ts: payload.ts ?? null,
  };
  touch();
}

function updateStatus(payload) {
  state.status = {
    condition: payload.condition || 'UNKNOWN',
    gasLeak: Boolean(payload.gasLeak),
    flame: Boolean(payload.flame),
    warning: Boolean(payload.warning),
    emergency: Boolean(payload.emergency),
    sensorFault: Boolean(payload.sensorFault),
    warmup: Boolean(payload.warmup),
    smokeHigh: Boolean(payload.smokeHigh),
    gasHigh: Boolean(payload.gasHigh),
    mq2Valid: payload.mq2Valid,
    mq6Valid: payload.mq6Valid,
    buzzerOk: payload.buzzerOk,
    mode: payload.mode || state.mode,
    servo: payload.servo || state.servo.position,
    ts: payload.ts ?? null,
  };
  if (payload.mode) state.mode = payload.mode;
  // Keep flame sensor mirror in sync with status for Reset gating
  if (typeof payload.flame === 'boolean') {
    state.sensors.flame = {
      ...state.sensors.flame,
      detected: payload.flame,
      ts: payload.ts ?? state.sensors.flame.ts,
    };
  }
  // Mirror live ESP calibration into dashboard Device controls
  if (
    payload.mq2Warn != null ||
    payload.mq2Alarm != null ||
    payload.mq6Warn != null ||
    payload.mq6Alarm != null ||
    payload.buzzerHz != null
  ) {
    updateCalibration(payload);
  }
  touch();
}

function updateServo(payload) {
  state.servo = {
    position: payload.position || 'CLOSED',
    angle: payload.angle ?? 0,
    demoOnly: payload.demoOnly !== false,
    emergencyOverride: Boolean(payload.emergencyOverride),
    ts: payload.ts ?? null,
  };
  touch();
}

function updateMode(payload) {
  if (typeof payload === 'string') {
    state.mode = payload.toUpperCase().includes('MANUAL') ? 'MANUAL' : 'AUTOMATIC';
  } else if (payload && payload.mode) {
    state.mode = String(payload.mode).toUpperCase();
  }
  state.status.mode = state.mode;
  touch();
}

function updateDevice(payload) {
  const now = Date.now();
  state.device = {
    online: true,
    id: payload.id || state.device.id,
    ip: payload.ip || null,
    rssi: payload.rssi ?? null,
    uptimeSec: payload.uptimeSec ?? null,
    firmware: payload.firmware || null,
    lastHeartbeat: now,
  };
  state.systemOnline = true;
  if (
    payload.mq2Warn != null ||
    payload.mq2Alarm != null ||
    payload.mq6Warn != null ||
    payload.mq6Alarm != null ||
    payload.buzzerHz != null
  ) {
    updateCalibration(payload);
  }
  touch();
}

function refreshDeviceOnline() {
  if (!state.device.lastHeartbeat) {
    state.device.online = false;
    state.systemOnline = false;
    return;
  }
  const online = Date.now() - state.device.lastHeartbeat < config.deviceOfflineMs;
  state.device.online = online;
  state.systemOnline = online;
}

function isEmergencyActive() {
  return (
    state.status.emergency ||
    state.status.gasLeak ||
    state.status.flame ||
    state.status.condition === 'GAS_LEAK' ||
    state.status.condition === 'FIRE'
  );
}

function getSnapshot() {
  refreshDeviceOnline();
  return JSON.parse(JSON.stringify(state));
}

module.exports = {
  state,
  setMqttConnected,
  updateMq2,
  updateMq6,
  updateFlame,
  updateStatus,
  updateServo,
  updateMode,
  updateDevice,
  updateCalibration,
  refreshDeviceOnline,
  isEmergencyActive,
  getSnapshot,
};
