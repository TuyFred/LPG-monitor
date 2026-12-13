const crypto = require('crypto');
const credentials = require('../authCredentials');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function validateCredentials(email, password) {
  const okEmail = timingSafeEqualStr(
    String(email || '').trim().toLowerCase(),
    String(credentials.email).trim().toLowerCase()
  );
  const okPass = timingSafeEqualStr(
    String(password || ''),
    String(credentials.password)
  );
  return okEmail && okPass;
}

function createToken(email) {
  const payload = {
    email: String(email).trim().toLowerCase(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', credentials.secret)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', credentials.secret)
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.query && req.query.token) return String(req.query.token);
  return null;
}

module.exports = {
  validateCredentials,
  createToken,
  verifyToken,
  getBearerToken,
  credentials,
};
