const path = require('path');
const fs = require('fs');

/**
 * Embed Node-RED in the same Node.js process (one server, no extra backend).
 * Editor: http://HOST:PORT/red
 */
async function startNodeRed(server, app) {
  let RED;
  try {
    RED = require('node-red');
  } catch {
    console.warn('[Node-RED] Package not installed — skipping. Run: npm install node-red');
    return null;
  }

  const userDir = path.join(__dirname, '..', 'node-red-data');
  if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });

  const settings = {
    httpAdminRoot: '/red',
    httpNodeRoot: '/red-api',
    userDir,
    flowFile: 'flows.json',
    functionGlobalContext: {
      getDb: () => require('./db/database').getDb(),
    },
    editorTheme: {
      page: { title: 'LPG Monitor — Node-RED' },
    },
    // Academic demo: open editor (protect in production if needed)
    adminAuth: undefined,
  };

  RED.init(server, settings);
  app.use(settings.httpAdminRoot, RED.httpAdmin);
  app.use(settings.httpNodeRoot, RED.httpNode);
  await RED.start();
  console.log('[Node-RED] Editor at /red');
  return RED;
}

module.exports = { startNodeRed };
