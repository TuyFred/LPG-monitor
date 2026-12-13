const { getDb } = require('../db/database');

let sensorWriteCount = 0;

function insertSensorReading(sensor, payload) {
  const db = getDb();
  sensorWriteCount += 1;
  db.insert(
    'sensor_readings',
    {
      sensor,
      raw: payload.raw ?? null,
      level: payload.level ?? (payload.detected ? 1 : 0),
      valid: payload.valid === false ? 0 : 1,
      payload: JSON.stringify(payload),
    },
    { immediate: sensorWriteCount % 20 === 0 }
  );
}

function insertAlarm(payload) {
  const db = getDb();
  return db.insert(
    'alarm_events',
    {
      type: payload.type || 'UNKNOWN',
      severity: payload.severity || 'INFO',
      message: payload.message || '',
      latched: payload.latched ? 1 : 0,
      payload: JSON.stringify(payload),
    },
    { immediate: true }
  );
}

function insertCommand(entry) {
  const db = getDb();
  return db.insert(
    'command_history',
    {
      action: entry.action,
      source: entry.source || 'dashboard',
      accepted: entry.accepted ? 1 : 0,
      reason: entry.reason || null,
      payload: JSON.stringify(entry.payload || {}),
    },
    { immediate: true }
  );
}

function insertDeviceEvent(eventType, detail) {
  const db = getDb();
  db.insert(
    'device_events',
    {
      event_type: eventType,
      detail: detail || null,
    },
    { immediate: true }
  );
}

function getSensorHistory({ sensor, limit = 200 } = {}) {
  const db = getDb();
  const rows = db.select('sensor_readings', {
    where: sensor ? (r) => r.sensor === sensor : null,
    limit,
    order: 'desc',
  });
  return rows.reverse();
}

function getAlarms({ limit = 100 } = {}) {
  const db = getDb();
  return db.select('alarm_events', { limit, order: 'desc' });
}

function getCommands({ limit = 100 } = {}) {
  const db = getDb();
  return db.select('command_history', { limit, order: 'desc' });
}

function getAnalytics() {
  const db = getDb();
  const alarms = db.select('alarm_events', { limit: 5000, order: 'asc' });
  const sensors = db.select('sensor_readings', { limit: 5000, order: 'asc' });
  const commands = db.select('command_history', { limit: 5000, order: 'asc' });

  const dayCounts = new Map();
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  for (const a of alarms) {
    const t = Date.parse(a.created_at);
    if (!Number.isFinite(t) || t < cutoff) continue;
    const day = new Date(t).toISOString().slice(0, 10);
    dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
  }
  const dailyAlarms = [...dayCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, count]) => ({ day, count }));

  const typeMap = new Map();
  for (const a of alarms) {
    typeMap.set(a.type, (typeMap.get(a.type) || 0) + 1);
  }
  const byType = [...typeMap.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  const totals = {
    sensorReadings: sensors.length,
    alarms: alarms.length,
    commands: commands.length,
    criticalAlarms: alarms.filter((a) => a.type === 'GAS_LEAK' || a.type === 'FIRE').length,
  };

  const recentMq = sensors
    .filter((r) => r.sensor === 'mq2' || r.sensor === 'mq6')
    .slice(-120)
    .map((r) => ({
      sensor: r.sensor,
      raw: r.raw,
      level: r.level,
      created_at: r.created_at,
    }));

  return { dailyAlarms, byType, totals, recentMq };
}

module.exports = {
  insertSensorReading,
  insertAlarm,
  insertCommand,
  insertDeviceEvent,
  getSensorHistory,
  getAlarms,
  getCommands,
  getAnalytics,
};
