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
  // Login is hardcoded in src/authCredentials.js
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
