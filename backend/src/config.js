const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function originMatches(pattern, origin) {
  if (!origin) return true;
  if (pattern === '*') return true;
  if (pattern === origin) return true;
  // https://*.vercel.app → any Vercel preview/production host
  if (pattern.includes('*')) {
    try {
      const u = new URL(origin);
      const m = pattern.match(/^(https?):\/\/(\*\.)?(.+)$/i);
      if (!m) return false;
      if (u.protocol !== `${m[1].toLowerCase()}:`) return false;
      const host = u.hostname.toLowerCase();
      const rest = m[3].toLowerCase().replace(/\/$/, '');
      if (m[2]) return host === rest || host.endsWith(`.${rest}`);
      return host === rest;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * CORS for local Vite + Vercel dashboard → live Node.js API.
 * Examples: * | http://localhost:5173,https://*.vercel.app
 */
function parseCorsOrigin(raw) {
  const value = (
    raw ||
    'http://localhost:5173,https://*.vercel.app,https://*.onrender.com'
  ).trim();
  if (value === '*') return true;

  const list = value.split(',').map((s) => s.trim()).filter(Boolean);
  if (list.length === 1 && !list[0].includes('*')) return list[0];

  return (origin, callback) => {
    if (!origin) return callback(null, true);
    const ok = list.some((entry) => originMatches(entry, origin));
    callback(null, ok ? origin : false);
  };
}

function resolveMqttUrl() {
  const raw = String(process.env.MQTT_URL || '').trim();
  const fallback = 'mqtt://broker.emqx.io:1883';
  // Ignore empty / placeholder HiveMQ templates left on Render
  if (!raw) return fallback;
  if (/xxxx|your[_-]?host|example\.com|changeme/i.test(raw)) {
    console.warn('[MQTT] Ignoring placeholder MQTT_URL=%s — using %s', raw, fallback);
    return fallback;
  }
  return raw;
}

const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  // Must match ESP32 public EMQX broker
  mqttUrl: resolveMqttUrl(),
  mqttUsername: /xxxx|your[_-]?host|example\.com|changeme/i.test(
    String(process.env.MQTT_URL || '')
  )
    ? ''
    : process.env.MQTT_USERNAME || '',
  mqttPassword: /xxxx|your[_-]?host|example\.com|changeme/i.test(
    String(process.env.MQTT_URL || '')
  )
    ? ''
    : process.env.MQTT_PASSWORD || '',
  mqttClientId:
    process.env.MQTT_CLIENT_ID ||
    `lpg-backend-${Math.random().toString(16).slice(2, 8)}`,
  deviceOfflineMs: Number(process.env.DEVICE_OFFLINE_MS || 30000),
  databasePath:
    process.env.DATABASE_PATH ||
    path.join(__dirname, '..', 'data', 'safety.json'),
  serveDashboard: String(process.env.SERVE_DASHBOARD || 'true').toLowerCase() !== 'false',
  // Login is hardcoded in src/authCredentials.js
  // Must match ESP32 topics (default: public EMQX gas-safety/esp32-01)
  topics: (() => {
    const root = (process.env.MQTT_TOPIC_ROOT || 'gas-safety/esp32-01').replace(/\/$/, '');
    return {
      mq2: `${root}/mq2`,
      mq6: `${root}/mq6`,
      flame: `${root}/flame`,
      status: `${root}/status`,
      alarm: `${root}/alarm`,
      mode: `${root}/mode`,
      servo: `${root}/servo`,
      command: `${root}/command`,
      device: `${root}/device`,
    };
  })(),
};

module.exports = config;
