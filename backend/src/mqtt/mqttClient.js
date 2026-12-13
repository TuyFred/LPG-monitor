const mqtt = require('mqtt');
const config = require('../config');
const stateService = require('../services/stateService');
const historyService = require('../services/historyService');

let client = null;
let ioRef = null;
let lastDeviceOnline = null;

function parsePayload(buffer) {
  const text = buffer.toString();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function emit(event, data) {
  if (ioRef) ioRef.emit(event, data);
}

function handleMessage(topic, message) {
  const payload = parsePayload(message);

  switch (topic) {
    case config.topics.mq2:
      stateService.updateMq2(payload);
      historyService.insertSensorReading('mq2', payload);
      emit('sensor:mq2', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.mq6:
      stateService.updateMq6(payload);
      historyService.insertSensorReading('mq6', payload);
      emit('sensor:mq6', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.flame:
      stateService.updateFlame(payload);
      historyService.insertSensorReading('flame', {
        raw: payload.detected ? 1 : 0,
        level: payload.detected ? 1 : 0,
        valid: true,
        ...payload,
      });
      emit('sensor:flame', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.status:
      stateService.updateStatus(payload);
      emit('status', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.alarm:
      historyService.insertAlarm(payload);
      emit('alarm', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.mode:
      stateService.updateMode(payload);
      emit('mode', stateService.state.mode);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.servo:
      stateService.updateServo(payload);
      emit('servo', payload);
      emit('state', stateService.getSnapshot());
      break;

    case config.topics.device: {
      const wasOnline = stateService.state.device.online;
      stateService.updateDevice(payload);
      if (!wasOnline) {
        historyService.insertDeviceEvent('ONLINE', JSON.stringify(payload));
      }
      emit('device', stateService.state.device);
      emit('state', stateService.getSnapshot());
      break;
    }

    default:
      break;
  }
}

function startMqtt(io) {
  ioRef = io;

  const options = {
    clientId: config.mqttClientId,
    clean: true,
    reconnectPeriod: 3000,
    connectTimeout: 15000,
  };

  if (config.mqttUsername) {
    options.username = config.mqttUsername;
    options.password = config.mqttPassword;
  }

  // For mqtts://, mqtt.js uses TLS automatically
  client = mqtt.connect(config.mqttUrl, options);

  client.on('connect', () => {
    console.log('[MQTT] Connected to', config.mqttUrl);
    stateService.setMqttConnected(true);
    emit('mqtt', { connected: true });

    const subs = [
      config.topics.mq2,
      config.topics.mq6,
      config.topics.flame,
      config.topics.status,
      config.topics.alarm,
      config.topics.mode,
      config.topics.servo,
      config.topics.device,
    ];
    client.subscribe(subs, { qos: 1 }, (err) => {
      if (err) console.error('[MQTT] Subscribe error', err);
      else console.log('[MQTT] Subscribed to safety topics');
    });
  });

  client.on('reconnect', () => {
    console.log('[MQTT] Reconnecting...');
  });

  client.on('close', () => {
    stateService.setMqttConnected(false);
    emit('mqtt', { connected: false });
  });

  client.on('error', (err) => {
    console.error('[MQTT] Error', err.message);
    if (/not authorized|bad username|identifier rejected/i.test(err.message)) {
      console.error(
        '[MQTT] Fix Render env: MQTT_URL (mqtts://…:8883), MQTT_USERNAME, MQTT_PASSWORD — same as ESP32 / HiveMQ'
      );
    }
    stateService.setMqttConnected(false);
  });

  client.on('message', handleMessage);

  // Device presence watcher
  setInterval(() => {
    stateService.refreshDeviceOnline();
    const online = stateService.state.device.online;
    if (lastDeviceOnline === null) {
      lastDeviceOnline = online;
      return;
    }
    if (lastDeviceOnline && !online) {
      historyService.insertDeviceEvent('OFFLINE', 'Heartbeat timeout');
      emit('device', stateService.state.device);
      emit('state', stateService.getSnapshot());
    }
    lastDeviceOnline = online;
  }, 5000);

  return client;
}

function publish(topic, payload, options = {}) {
  if (!client || !client.connected) return false;
  const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
  client.publish(topic, data, options);
  return true;
}

function getClient() {
  return client;
}

module.exports = { startMqtt, publish, getClient };
