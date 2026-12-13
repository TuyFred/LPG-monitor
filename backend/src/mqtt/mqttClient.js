const mqtt = require('mqtt');
const config = require('../config');
const stateService = require('../services/stateService');
const historyService = require('../services/historyService');

let client = null;
let ioRef = null;
let lastDeviceOnline = null;
let lastMessageAt = null;
let lastTopic = null;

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

function topicTail(topic) {
  const parts = String(topic || '').split('/');
  return parts[parts.length - 1] || '';
}

function handleMessage(topic, message) {
  const payload = parsePayload(message);
  lastMessageAt = Date.now();
  lastTopic = topic;

  const key =
    topic === config.topics.mq2 || topicTail(topic) === 'mq2'
      ? 'mq2'
      : topic === config.topics.mq6 || topicTail(topic) === 'mq6'
        ? 'mq6'
        : topic === config.topics.flame || topicTail(topic) === 'flame'
          ? 'flame'
          : topic === config.topics.status || topicTail(topic) === 'status'
            ? 'status'
            : topic === config.topics.alarm || topicTail(topic) === 'alarm'
              ? 'alarm'
              : topic === config.topics.mode || topicTail(topic) === 'mode'
                ? 'mode'
                : topic === config.topics.servo || topicTail(topic) === 'servo'
                  ? 'servo'
                  : topic === config.topics.device || topicTail(topic) === 'device'
                    ? 'device'
                    : null;

  if (!key) return;

  switch (key) {
    case 'mq2':
      stateService.updateMq2(payload);
      historyService.insertSensorReading('mq2', payload);
      emit('sensor:mq2', payload);
      emit('state', stateService.getSnapshot());
      break;

    case 'mq6':
      stateService.updateMq6(payload);
      historyService.insertSensorReading('mq6', payload);
      emit('sensor:mq6', payload);
      emit('state', stateService.getSnapshot());
      break;

    case 'flame':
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

    case 'status':
      stateService.updateStatus(payload);
      emit('status', payload);
      emit('state', stateService.getSnapshot());
      break;

    case 'alarm':
      historyService.insertAlarm(payload);
      emit('alarm', payload);
      emit('state', stateService.getSnapshot());
      break;

    case 'mode':
      stateService.updateMode(payload);
      emit('mode', stateService.state.mode);
      emit('state', stateService.getSnapshot());
      break;

    case 'servo':
      stateService.updateServo(payload);
      emit('servo', payload);
      emit('state', stateService.getSnapshot());
      break;

    case 'device': {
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
    connectTimeout: 20000,
  };

  if (config.mqttUsername) {
    options.username = config.mqttUsername;
    options.password = config.mqttPassword;
  }

  console.log('[MQTT] Connecting to', config.mqttUrl, 'as', config.mqttClientId);
  console.log('[MQTT] Topics root', config.topics.status.replace(/\/status$/, ''));

  client = mqtt.connect(config.mqttUrl, options);

  client.on('connect', () => {
    console.log('[MQTT] Connected to', config.mqttUrl);
    stateService.setMqttConnected(true);
    emit('mqtt', { connected: true });

    const root = (process.env.MQTT_TOPIC_ROOT || 'gas-safety/esp32-01').replace(/\/$/, '');
    const subs = [
      `${root}/#`,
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
      else console.log('[MQTT] Subscribed', root + '/#');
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
        '[MQTT] For public EMQX use MQTT_URL=mqtt://broker.emqx.io:1883 with empty username/password'
      );
    }
    stateService.setMqttConnected(false);
  });

  client.on('message', handleMessage);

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

function getMqttStatus() {
  return {
    connected: Boolean(client && client.connected),
    url: config.mqttUrl,
    clientId: config.mqttClientId,
    topics: config.topics,
    lastMessageAt,
    lastTopic,
  };
}

module.exports = { startMqtt, publish, getClient, getMqttStatus };
