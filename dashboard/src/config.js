function trimUrl(value) {
  return String(value || '').trim().replace(/\/$/, '');
}

/**
 * Backend base URL.
 * On Vercel you MUST set VITE_API_URL / VITE_SOCKET_URL to your Node host
 * (Railway/Render). Same-origin only works when Express serves the dashboard.
 */
export function getApiBase() {
  const fromEnv = trimUrl(import.meta.env.VITE_API_URL);
  if (fromEnv) return fromEnv;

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
