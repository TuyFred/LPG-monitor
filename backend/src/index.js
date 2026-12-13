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
app.use(express.json());

app.get('/api', (_req, res) => {
  res.json({
    name: 'LPG Monitor Backend',
    health: '/api/health',
  });
});

app.use('/api/auth', authRouter);
app.use('/api', apiRouter);

const dashboardDist = path.join(__dirname, '..', '..', 'dashboard', 'dist');
if (config.serveDashboard && fs.existsSync(dashboardDist)) {
  app.use(express.static(dashboardDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(dashboardDist, 'index.html'));
  });
  console.log('[Host] Serving dashboard from', dashboardDist);
}

attachSocketHandlers(io);
startMqtt(io);

server.listen(config.port, () => {
  console.log(`Backend listening on http://localhost:${config.port}`);
  console.log(`CORS origin: ${JSON.stringify(config.corsOrigin)}`);
  console.log(`History store: ${path.resolve(getDb().path)}`);
});
