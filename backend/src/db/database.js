const fs = require('fs');
const path = require('path');
const config = require('../config');

/**
 * JSON history store — all captured sensor/alarm/command data is persisted to disk.
 */
const emptyDb = () => ({
  sensor_readings: [],
  alarm_events: [],
  command_history: [],
  device_events: [],
  sequences: {
    sensor_readings: 1,
    alarm_events: 1,
    command_history: 1,
    device_events: 1,
  },
});

let cache = null;
let writeTimer = null;

function dbPath() {
  const configured = config.databasePath;
  if (configured.endsWith('.db')) {
    return configured.replace(/\.db$/i, '.json');
  }
  return configured.endsWith('.json') ? configured : `${configured}.json`;
}

function ensureLoaded() {
  if (cache) return cache;
  const file = dbPath();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      cache = {
        ...emptyDb(),
        ...parsed,
        sequences: { ...emptyDb().sequences, ...(parsed.sequences || {}) },
      };
    } catch (err) {
      console.error('[DB] Corrupt file, starting fresh backup', err.message);
      try {
        fs.copyFileSync(file, `${file}.corrupt-${Date.now()}.bak`);
      } catch {
        /* ignore */
      }
      cache = emptyDb();
    }
  } else {
    cache = emptyDb();
    persistSync();
  }
  return cache;
}

function persistSync() {
  if (!cache) return;
  const file = dbPath();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function schedulePersist() {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      persistSync();
    } catch (err) {
      console.error('[DB] Persist failed', err.message);
    }
  }, 200);
}

function nextId(table) {
  const db = ensureLoaded();
  const id = db.sequences[table] || 1;
  db.sequences[table] = id + 1;
  return id;
}

function nowSql() {
  return new Date().toISOString();
}

function insert(table, row, options = {}) {
  const immediate = Boolean(options.immediate);
  const db = ensureLoaded();
  const id = nextId(table);
  const full = { id, created_at: nowSql(), ...row };
  db[table].push(full);

  const limits = {
    sensor_readings: 8000,
    alarm_events: 3000,
    command_history: 3000,
    device_events: 1500,
  };
  const limit = limits[table] || 5000;
  if (db[table].length > limit) {
    db[table] = db[table].slice(db[table].length - limit);
  }

  if (immediate) {
    if (writeTimer) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    persistSync();
  } else {
    schedulePersist();
  }
  return id;
}

function select(table, { where, limit, order = 'desc' } = {}) {
  const db = ensureLoaded();
  let rows = [...(db[table] || [])];
  if (where) rows = rows.filter(where);
  rows.sort((a, b) => (order === 'desc' ? b.id - a.id : a.id - b.id));
  if (limit) rows = rows.slice(0, limit);
  return rows;
}

function getDb() {
  ensureLoaded();
  return { path: dbPath(), insert, select, persistSync };
}

function initSchema() {
  ensureLoaded();
  persistSync();
}

// Flush on process exit
function flushOnExit() {
  try {
    if (writeTimer) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    if (cache) persistSync();
  } catch {
    /* ignore */
  }
}

process.on('exit', flushOnExit);
process.on('SIGINT', () => {
  flushOnExit();
  process.exit(0);
});
process.on('SIGTERM', () => {
  flushOnExit();
  process.exit(0);
});

module.exports = { getDb, initSchema, dbPath };
