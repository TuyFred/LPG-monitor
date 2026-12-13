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
 * Backend base URL priority:
 * 1) VITE_API_URL (build-time)
 * 2) localStorage (login form)
 * 3) same origin (when not on Vercel)
 */
export function getApiBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);
  if (fromEnv) return fromEnv;

  const stored = getStoredApiBase();
  if (stored) return stored;

  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    const onVercel = hostname.endsWith('.vercel.app') || hostname.includes('vercel');
    if (onVercel) return '';
    return origin;
  }
  return '';
}

export function getSocketBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_SOCKET_URL);
  if (fromEnv) return fromEnv;
  return getApiBase();
}

export function needsApiUrlInput() {
  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);
  if (fromEnv) return false;
  if (typeof window === 'undefined') return false;
  const { hostname } = window.location;
  return hostname.endsWith('.vercel.app') || hostname.includes('vercel');
}
