const path = require('path');
const fs = require('fs');
const config = require('./config');

function parseMqttUrl(raw) {
  try {
    const u = new URL(raw);
    const usetls = u.protocol === 'mqtts:' || u.protocol === 'ssl:';
    const port =
      u.port ||
      (usetls ? '8883' : '1883');
    return {
      broker: u.hostname || '127.0.0.1',
      port: String(port),
      usetls,
      username: config.mqttUsername || u.username || '',
      password: config.mqttPassword || u.password || '',
    };
  } catch {
    return null;
  }
}

/**
 * Keep Node-RED broker config aligned with MQTT_URL so Render
 * does not spam mqtt://localhost:1883.
 */
function syncFlowsBroker(flowFile) {
  if (!fs.existsSync(flowFile)) return;

  let flows;
  try {
    flows = JSON.parse(fs.readFileSync(flowFile, 'utf8'));
  } catch {
    return;
  }

  const parsed = parseMqttUrl(config.mqttUrl);
  let changed = false;

  for (const node of flows) {
    if (node.type !== 'mqtt-broker') continue;

    // Never auto-connect to localhost on cloud hosts
    const isLocal =
      !parsed ||
      parsed.broker === 'localhost' ||
      parsed.broker === '127.0.0.1';

    if (parsed && !isLocal) {
      if (node.broker !== parsed.broker) {
        node.broker = parsed.broker;
        changed = true;
      }
      if (String(node.port) !== parsed.port) {
        node.port = parsed.port;
        changed = true;
      }
      if (Boolean(node.usetls) !== parsed.usetls) {
        node.usetls = parsed.usetls;
        changed = true;
      }
      // Prefer Node.js MQTT client for live data; avoid double connect / auth noise
      if (node.autoConnect !== false) {
        node.autoConnect = false;
        changed = true;
      }
    } else if (node.autoConnect !== false) {
      node.autoConnect = false;
      changed = true;
    }
  }

  if (changed) {
    fs.writeFileSync(flowFile, JSON.stringify(flows, null, 2));
    console.log('[Node-RED] Synced mqtt-broker from MQTT_URL (autoConnect=false)');
  }
}

/**
 * Embed Node-RED in the same Node.js process.
 * Editor: /red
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

  syncFlowsBroker(flowFile);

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
  console.log(
    '[Node-RED] Editor at http://localhost:' + (process.env.PORT || 4000) + '/red'
  );
  return RED;
}

module.exports = { startNodeRed };
