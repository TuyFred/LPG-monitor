const STORAGE_KEY = 'lpg_api_base';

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

/**
 * Local-first API URL:
 * - Vite on :5173 → http://localhost:4000
 * - Served by Express on :4000 → same origin
 */
export function getApiBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);
  if (fromEnv) return fromEnv;

  const stored = getStoredApiBase();
  if (stored) return stored;

  if (typeof window !== 'undefined') {
    const { hostname, origin, port } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      if (port === '5173' || port === '4173') return 'http://localhost:4000';
      return origin;
    }
    return origin;
  }

  return 'http://localhost:4000';
}

export function getSocketBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_SOCKET_URL);
  if (fromEnv) return fromEnv;
  return getApiBase();
}

export function needsApiUrlInput() {
  return false;
}
