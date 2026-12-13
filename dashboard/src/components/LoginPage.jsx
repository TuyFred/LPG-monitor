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
    () => bakedApi || getStoredApiBase() || getApiBase() || ''
  );
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError?.('');
    try {
      if (hosted) {
        const cleaned = setApiBase(apiUrl);
        if (!cleaned) {
          const msg = 'Enter your live Node.js backend URL (e.g. Cloudflare Tunnel).';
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
      <form className="login-card glass" onSubmit={submit}>
        <div className="login-brand">
          <img src="/icons/icon-192.png" alt="" />
          <div>
            <h1>LPG Monitor</h1>
            <p>{hosted ? 'Vercel UI · live Node.js data' : 'Sign in'}</p>
          </div>
        </div>

        <label className="login-field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
              required
            />
            <button type="button" className="link-btn" onClick={() => setShow((v) => !v)}>
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>

        {hosted && (
          <label className="login-field">
            <span>Live backend URL (Node.js)</span>
            <input
              type="url"
              placeholder="https://xxxx.trycloudflare.com"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              required
              autoComplete="off"
            />
          </label>
        )}

        {error && <div className="login-error">{error}</div>}

        <button type="submit" className="btn primary login-submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Login'}
        </button>

        {hosted && (
          <p className="login-hint">
            Vercel hosts the dashboard only. Keep Node.js running locally and expose it
            with <code>.\scripts\expose-backend.ps1</code>, then paste that HTTPS URL here.
          </p>
        )}
      </form>
    </div>
  );
}
