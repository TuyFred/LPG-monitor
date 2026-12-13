import { useState } from 'react';
import { getStoredApiBase, needsApiUrlInput, setApiBase } from '../config';

export default function LoginPage({ onLogin, error, setError }) {
  const showApiField = needsApiUrlInput();
  const [email, setEmail] = useState('lpg@system.com');
  const [password, setPassword] = useState('');
  const [apiUrl, setApiUrl] = useState(() => getStoredApiBase());
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError?.('');
    try {
      if (showApiField) {
        if (!apiUrl.trim()) {
          setError?.('Paste your Render/Railway backend URL first');
          return;
        }
        setApiBase(apiUrl);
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
            <p>Sign in</p>
          </div>
        </div>

        {showApiField && (
          <label className="login-field">
            <span>Backend URL</span>
            <input
              type="url"
              placeholder="https://your-app.onrender.com"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              required
            />
          </label>
        )}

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

        {error && <div className="login-error">{error}</div>}

        <button type="submit" className="btn primary login-submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Login'}
        </button>

        <p className="login-hint">
          {showApiField
            ? 'Deploy the Node app on Render, then paste that URL above.'
            : 'lpg@system.com'}
        </p>
      </form>
    </div>
  );
}
