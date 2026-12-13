const http = require('http');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const config = require('./config');
const { getDb } = require('./db/database');
const apiRouter = require('./routes/api');
const authRouter = require('./routes/auth');
const { startMqtt } = require('./mqtt/mqttClient');
const { attachSocketHandlers } = require('./socket/socketHub');
const { startNodeRed } = require('./nodeRed');
const credentials = require('./authCredentials');

getDb();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: config.corsOrigin,
    methods: ['GET', 'POST'],
  },
});

app.set('io', io);

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '2mb' }));

app.get('/api', (_req, res) => {
  res.json({
    name: 'LPG Monitor',
    health: '/api/health',
    nodeRed: '/red',
    login: credentials.email,
  });
});

app.use('/api/auth', authRouter);
app.use('/api', apiRouter);

attachSocketHandlers(io);
startMqtt(io);

async function boot() {
  await startNodeRed(server, app);

  const dashboardDist = path.join(__dirname, '..', '..', 'dashboard', 'dist');
  if (config.serveDashboard && fs.existsSync(dashboardDist)) {
    app.use(express.static(dashboardDist));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/socket.io') ||
        req.path.startsWith('/red') ||
        req.path.startsWith('/red-api')
      ) {
        return next();
      }
      res.sendFile(path.join(dashboardDist, 'index.html'));
    });
    console.log('[Host] Serving dashboard from', dashboardDist);
  }

  server.listen(config.port, () => {
    console.log(`LPG Monitor on http://localhost:${config.port}`);
    console.log(`Login: ${credentials.email}`);
    console.log(`Node-RED: http://localhost:${config.port}/red`);
    console.log(`History: ${path.resolve(getDb().path)}`);
  });
}

boot().catch((err) => {
  console.error('Boot failed', err);
  process.exit(1);
});
