const { getDb, initSchema, dbPath } = require('./database');

initSchema();
const db = getDb();
console.log('Database initialized at:', dbPath());
db.persistSync();
