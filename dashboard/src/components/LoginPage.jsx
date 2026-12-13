import { useState } from 'react';
import {
  getApiBase,
  getStoredApiBase,
  setApiBase,
  showApiUrlField,
} from '../config';

export default function LoginPage({ onLogin, error, setError }) {
  const hosted = showApiUrlField();
  const bakedApi = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  const [email, setEmail] = useState('lpg@system.com');
  const [password, setPassword] = useState('');
  const [apiUrl, setApiUrl] = useState(
    () => bakedApi || getStoredApiBase() || getApiBase() || 'https://lpg-monitor-7tsh.onrender.com'
  );
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);
  const [showApi, setShowApi] = useState(() => hosted && !(bakedApi || getStoredApiBase()));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError?.('');
    try {
      if (hosted) {
        const cleaned = setApiBase(apiUrl);
        if (!cleaned) {
          setShowApi(true);
          const msg = 'Enter your live API URL (Render).';
          setError?.(msg);
          throw new Error(msg);
        }
      }
      await onLogin(email.trim(), password);
    } catch {
      /* error shown by parent */
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-aura" aria-hidden="true" />
      <div className="login-grid" aria-hidden="true" />

      <form className="login-panel" onSubmit={submit}>
        <header className="login-hero">
          <div className="login-mark">
            <img src="/icons/icon-192.png" alt="" />
            <span className="login-mark-ring" />
          </div>
          <h1>LPG Monitor</h1>
          <p>Gas leak &amp; fire safety — live IoT dashboard</p>
        </header>

        <div className="login-fields">
          <label className="login-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="lpg@system.com"
              required
            />
          </label>

          <label className="login-field">
            <span>Password</span>
            <div className="login-pass">
              <input
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
              />
              <button
                type="button"
                className="login-eye"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? 'Hide password' : 'Show password'}
              >
                {show ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {hosted && (
            <div className="login-api">
              <button
                type="button"
                className="login-api-toggle"
                onClick={() => setShowApi((v) => !v)}
                aria-expanded={showApi}
              >
                <span>API server</span>
                <span className="login-api-meta">{showApi ? 'Hide' : 'Change'}</span>
              </button>
              {showApi && (
                <label className="login-field login-api-field">
                  <span>Live backend URL</span>
                  <input
                    type="url"
                    placeholder="https://lpg-monitor-7tsh.onrender.com"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    required
                    autoComplete="off"
                  />
                </label>
              )}
            </div>
          )}

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="login-submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </div>

        <footer className="login-foot">
          <span className="login-dot" />
          Secure session · MQTT live data
        </footer>
      </form>
    </div>
  );
}
