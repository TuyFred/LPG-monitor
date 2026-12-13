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
let writesSinceBackup = 0;

function dbPath() {
  const configured = config.databasePath;
  if (configured.endsWith('.db')) {
    return configured.replace(/\.db$/i, '.json');
  }
  return configured.endsWith('.json') ? configured : `${configured}.json`;
}

function backupPath() {
  return `${dbPath()}.bak`;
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
      console.error('[DB] Corrupt file, trying backup', err.message);
      try {
        fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`);
        if (fs.existsSync(backupPath())) {
          const parsed = JSON.parse(fs.readFileSync(backupPath(), 'utf8'));
          cache = {
            ...emptyDb(),
            ...parsed,
            sequences: { ...emptyDb().sequences, ...(parsed.sequences || {}) },
          };
          console.log('[DB] Restored from .bak');
        } else {
          cache = emptyDb();
        }
      } catch {
        cache = emptyDb();
      }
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
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const tmp = `${file}.tmp`;
  const payload = JSON.stringify(cache, null, 2);
  fs.writeFileSync(tmp, payload, 'utf8');
  fs.renameSync(tmp, file);

  writesSinceBackup += 1;
  if (writesSinceBackup >= 25) {
    writesSinceBackup = 0;
    try {
      fs.copyFileSync(file, backupPath());
    } catch (err) {
      console.error('[DB] Backup failed', err.message);
    }
  }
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
  }, 150);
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
    sensor_readings: 10000,
    alarm_events: 5000,
    command_history: 5000,
    device_events: 2000,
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

function flushOnExit() {
  try {
    if (writeTimer) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    if (cache) {
      writesSinceBackup = 25;
      persistSync();
    }
  } catch {
    /* ignore */
  }
}

// Safety flush every 5s if dirty timer pending, plus always flush on exit
setInterval(() => {
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
    try {
      persistSync();
    } catch (err) {
      console.error('[DB] Interval flush failed', err.message);
    }
  }
}, 5000).unref?.();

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
