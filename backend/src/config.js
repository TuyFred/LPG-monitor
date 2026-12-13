const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function parseCorsOrigin(raw) {
  const value = (raw || 'http://localhost:5173').trim();
  if (value === '*') return true;
  if (value.includes(',')) {
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return value;
}

const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  mqttUrl: process.env.MQTT_URL || 'mqtt://localhost:1883',
  mqttUsername: process.env.MQTT_USERNAME || '',
  mqttPassword: process.env.MQTT_PASSWORD || '',
  mqttClientId: process.env.MQTT_CLIENT_ID || 'lpg-backend-01',
  deviceOfflineMs: Number(process.env.DEVICE_OFFLINE_MS || 30000),
  databasePath:
    process.env.DATABASE_PATH ||
    path.join(__dirname, '..', 'data', 'safety.json'),
  serveDashboard: String(process.env.SERVE_DASHBOARD || 'true').toLowerCase() !== 'false',
  authEmail: process.env.AUTH_EMAIL || 'lpg@system.com',
  authPassword: process.env.AUTH_PASSWORD || 'Password123@!',
  authSecret: process.env.AUTH_SECRET || 'lpg-monitor-dev-secret-change-me',
  topics: {
    mq2: 'home/safety/mq2',
    mq6: 'home/safety/mq6',
    flame: 'home/safety/flame',
    status: 'home/safety/status',
    alarm: 'home/safety/alarm',
    mode: 'home/safety/mode',
    servo: 'home/safety/servo',
    command: 'home/safety/command',
    device: 'home/safety/device',
  },
};

module.exports = config;
