const { verifyToken, getBearerToken } = require('../services/authService');

function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  req.user = payload;
  return next();
}

module.exports = { requireAuth };
