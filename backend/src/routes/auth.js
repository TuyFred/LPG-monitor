const express = require('express');
const {
  validateCredentials,
  createToken,
  verifyToken,
  getBearerToken,
} = require('../services/authService');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const email = req.body?.email;
  const password = req.body?.password;

  if (!validateCredentials(email, password)) {
    return res.status(401).json({ ok: false, error: 'Invalid email or password' });
  }

  const token = createToken(email);
  return res.json({
    ok: true,
    token,
    user: { email: String(email).trim().toLowerCase() },
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ ok: true, user: { email: req.user.email } });
});

router.post('/logout', (_req, res) => {
  res.json({ ok: true });
});

router.get('/verify', (req, res) => {
  const payload = verifyToken(getBearerToken(req));
  if (!payload) return res.status(401).json({ ok: false });
  return res.json({ ok: true, user: { email: payload.email } });
});

module.exports = router;
