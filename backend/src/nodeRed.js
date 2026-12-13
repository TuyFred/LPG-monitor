const path = require('path');
const fs = require('fs');

/**
 * Embed Node-RED in the same local Node.js process.
 * Editor: http://localhost:4000/red
 */
async function startNodeRed(server, app) {
  let RED;
  try {
    RED = require('node-red');
  } catch {
    console.warn('[Node-RED] Not installed. Run: npm install');
    return null;
  }

  const userDir = path.join(__dirname, '..', 'node-red-data');
  if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });

  const flowFile = path.join(userDir, 'flows.json');
  const template = path.join(__dirname, 'node-red-flows.template.json');
  if (!fs.existsSync(flowFile) && fs.existsSync(template)) {
    fs.copyFileSync(template, flowFile);
    console.log('[Node-RED] Seeded starter flows.json');
  }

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
    adminAuth: undefined,
  };

  RED.init(server, settings);
  app.use(settings.httpAdminRoot, RED.httpAdmin);
  app.use(settings.httpNodeRoot, RED.httpNode);
  await RED.start();
  console.log('[Node-RED] Editor at http://localhost:' + (process.env.PORT || 4000) + '/red');
  return RED;
}

module.exports = { startNodeRed };
