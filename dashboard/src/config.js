const STORAGE_KEY = 'lpg_api_base';
const DEFAULT_CLOUD_API = 'https://lpg-monitor-7tsh.onrender.com';

function trimUrl(value) {
  return String(value || '').trim().replace(/\/$/, '');
}

function isLocalUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimUrl(url));
}

export function setApiBase(url) {
  const cleaned = trimUrl(url);
  if (typeof window === 'undefined') return cleaned;
  if (cleaned) localStorage.setItem(STORAGE_KEY, cleaned);
  else localStorage.removeItem(STORAGE_KEY);
  return cleaned;
}

export function getStoredApiBase() {
  if (typeof window === 'undefined') return '';
  const stored = trimUrl(localStorage.getItem(STORAGE_KEY) || '');
  // Drop stale localhost saved from older login screens
  if (isLocalUrl(stored)) {
    localStorage.removeItem(STORAGE_KEY);
    return '';
  }
  return stored;
}

export function isLocalHost() {
  if (typeof window === 'undefined') return true;
  const { hostname } = window.location;
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/**
 * Live API / Socket.IO base URL.
 * Default = Render cloud so Auto/Manual + sensors work without a local backend.
 * Set VITE_USE_LOCAL_API=true to force http://localhost:4000 while developing.
 */
export function getApiBase() {
  const useLocal =
    String(import.meta.env.VITE_USE_LOCAL_API || '').toLowerCase() === 'true';

  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);

  if (useLocal) {
    return fromEnv && isLocalUrl(fromEnv) ? fromEnv : 'http://localhost:4000';
  }

  // Prefer real cloud URL even if .env still says localhost
  if (fromEnv && !isLocalUrl(fromEnv)) return fromEnv;

  if (typeof window !== 'undefined') {
    const { hostname, origin, port } = window.location;

    // Hosted Vercel UI → always Render API
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return getStoredApiBase() || DEFAULT_CLOUD_API;
    }

    // Local Vite: use cloud API so live ESP32 data works without `backend` running
    if (port === '5173' || port === '4173') {
      return getStoredApiBase() || DEFAULT_CLOUD_API;
    }

    return origin;
  }

  return DEFAULT_CLOUD_API;
}

export function getSocketBase() {
  const useLocal =
    String(import.meta.env.VITE_USE_LOCAL_API || '').toLowerCase() === 'true';
  const fromEnv = trimUrl(import.meta.env.VITE_SOCKET_URL);

  if (useLocal) {
    return fromEnv && isLocalUrl(fromEnv) ? fromEnv : 'http://localhost:4000';
  }

  if (fromEnv && !isLocalUrl(fromEnv)) return fromEnv;
  return getApiBase();
}

export function showApiUrlField() {
  return false;
}

export function needsApiUrlInput() {
  return false;
}
