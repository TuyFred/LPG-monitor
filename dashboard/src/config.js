const STORAGE_KEY = 'lpg_api_base';
const DEFAULT_CLOUD_API = 'https://lpg-monitor-7tsh.onrender.com';

function trimUrl(value) {
  return String(value || '').trim().replace(/\/$/, '');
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
  return trimUrl(localStorage.getItem(STORAGE_KEY) || '');
}

export function isLocalHost() {
  if (typeof window === 'undefined') return true;
  const { hostname } = window.location;
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/**
 * API URL:
 * - Vite local → http://localhost:4000
 * - Vercel → VITE_API_URL or Render default
 */
export function getApiBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const { hostname, origin, port } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      if (port === '5173' || port === '4173') return 'http://localhost:4000';
      return origin;
    }
    return getStoredApiBase() || DEFAULT_CLOUD_API;
  }

  return 'http://localhost:4000';
}

export function getSocketBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_SOCKET_URL);
  if (fromEnv) return fromEnv;
  return getApiBase();
}

export function showApiUrlField() {
  return false;
}

export function needsApiUrlInput() {
  return false;
}
