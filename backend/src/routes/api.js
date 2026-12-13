const express = require('express');
const stateService = require('../services/stateService');
const historyService = require('../services/historyService');
const commandService = require('../services/commandService');
const { publish } = require('../mqtt/mqttClient');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'lpg-detection-backend' });
});

router.get('/state', requireAuth, (_req, res) => {
  res.json(stateService.getSnapshot());
});

router.get('/history/sensors', requireAuth, (req, res) => {
  const sensor = req.query.sensor;
  const limit = Number(req.query.limit || 200);
  res.json(historyService.getSensorHistory({ sensor, limit }));
});

router.get('/history/alarms', requireAuth, (req, res) => {
  const limit = Number(req.query.limit || 100);
  res.json(historyService.getAlarms({ limit }));
});

router.get('/history/commands', requireAuth, (req, res) => {
  const limit = Number(req.query.limit || 100);
  res.json(historyService.getCommands({ limit }));
});

router.get('/analytics', requireAuth, (_req, res) => {
  res.json(historyService.getAnalytics());
});

router.post('/command', requireAuth, (req, res) => {
  const result = commandService.processCommand(publish, req.body || {});
  req.app.get('io').emit('command', result);
  req.app.get('io').emit('state', stateService.getSnapshot());
  res.status(result.accepted ? 200 : 409).json(result);
});

module.exports = router;
