import { useCallback, useEffect, useState } from 'react';
import { getApiBase } from '../config';

const TOKEN_KEY = 'lpg_auth_token';
const USER_KEY = 'lpg_auth_user';

export function useAuth() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [checking, setChecking] = useState(Boolean(token));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setChecking(false);
      return;
    }

    const api = getApiBase();
    if (!api) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    fetch(`${api}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('invalid');
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setUser(data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setToken('');
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(async (email, password) => {
    setError('');
    const api = getApiBase();
    if (!api) {
      const msg =
        'Set Live backend URL (Node.js). On Vercel the UI alone cannot serve live MQTT data.';
      setError(msg);
      throw new Error(msg);
    }

    let res;
    try {
      res = await fetch(`${api}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      const msg = `Cannot reach Node.js backend at ${api}. Is it running and exposed (tunnel)?`;
      setError(msg);
      throw new Error(msg);
    }

    if (res.status === 405) {
      const msg =
        'That URL is not the Node.js API (405). Use your tunnel / localhost:4000 backend URL, not the Vercel site.';
      setError(msg);
      throw new Error(msg);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      const msg = data.error || `Login failed (${res.status})`;
      setError(msg);
      throw new Error(msg);
    }
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken('');
    setUser(null);
  }, []);

  return {
    token,
    user,
    checking,
    error,
    isAuthenticated: Boolean(token && user),
    login,
    logout,
    setError,
  };
}
