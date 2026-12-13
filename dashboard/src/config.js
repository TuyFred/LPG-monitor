const STORAGE_KEY = 'lpg_api_base';
/** Live Node.js API on Render (ESP32 → EMQX → this server → dashboard) */
export const CLOUD_API = 'https://lpg-monitor-7tsh.onrender.com';

function trimUrl(value) {
  return String(value || '').trim().replace(/\/$/, '');
}

function isLocalUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimUrl(url));
}

export function setApiBase(url) {
  const cleaned = trimUrl(url);
  if (typeof window === 'undefined') return cleaned;
  if (cleaned && !isLocalUrl(cleaned)) localStorage.setItem(STORAGE_KEY, cleaned);
  else localStorage.removeItem(STORAGE_KEY);
  return cleaned;
}

export function getStoredApiBase() {
  if (typeof window === 'undefined') return '';
  const stored = trimUrl(localStorage.getItem(STORAGE_KEY) || '');
  if (!stored || isLocalUrl(stored)) {
    if (stored) localStorage.removeItem(STORAGE_KEY);
    return '';
  }
  return stored;
}

/**
 * Always use Render for live Auto/Manual + sensors.
 * Only local backend when VITE_USE_LOCAL_API=true
 */
export function getApiBase() {
  if (String(import.meta.env.VITE_USE_LOCAL_API || '').toLowerCase() === 'true') {
    return 'http://localhost:4000';
  }

  const envApi = trimUrl(import.meta.env.VITE_API_URL);
  if (envApi && !isLocalUrl(envApi)) return envApi;

  const stored = getStoredApiBase();
  if (stored) return stored;

  return CLOUD_API;
}

export function getSocketBase() {
  if (String(import.meta.env.VITE_USE_LOCAL_API || '').toLowerCase() === 'true') {
    return 'http://localhost:4000';
  }

  const envSocket = trimUrl(import.meta.env.VITE_SOCKET_URL);
  if (envSocket && !isLocalUrl(envSocket)) return envSocket;

  return getApiBase();
}

export function showApiUrlField() {
  return false;
}

export function needsApiUrlInput() {
  return false;
}
