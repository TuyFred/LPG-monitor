const stateService = require('../services/stateService');
const historyService = require('../services/historyService');
const commandService = require('../services/commandService');
const { publish } = require('../mqtt/mqttClient');
const { verifyToken } = require('../services/authService');

function attachSocketHandlers(io) {
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token ||
      null;
    const payload = verifyToken(token);
    if (!payload) {
      return next(new Error('Unauthorized'));
    }
    socket.user = payload;
    return next();
  });

  io.on('connection', (socket) => {
    console.log('[Socket.IO] Client connected', socket.id, socket.user?.email);
    socket.emit('state', stateService.getSnapshot());
    socket.emit('mqtt', { connected: stateService.state.mqttConnected });

    socket.on('command', (body, ack) => {
      const result = commandService.processCommand(publish, body || {});
      io.emit('command', result);
      io.emit('state', stateService.getSnapshot());
      if (typeof ack === 'function') ack(result);
    });

    socket.on('getHistory', (query, ack) => {
      const data = {
        sensors: historyService.getSensorHistory({
          sensor: query?.sensor,
          limit: query?.limit || 200,
        }),
        alarms: historyService.getAlarms({ limit: query?.alarmLimit || 50 }),
        commands: historyService.getCommands({ limit: query?.commandLimit || 50 }),
        analytics: historyService.getAnalytics(),
      };
      if (typeof ack === 'function') ack(data);
      else socket.emit('history', data);
    });

    socket.on('disconnect', () => {
      console.log('[Socket.IO] Client disconnected', socket.id);
    });
  });
}

module.exports = { attachSocketHandlers };
