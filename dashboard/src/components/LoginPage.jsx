import { useState } from 'react';

export default function LoginPage({ onLogin, error, setError }) {
  const [email, setEmail] = useState('lpg@system.com');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError?.('');
    try {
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
          Use the one Node server (Render/Railway). Login is saved in backend code.
        </p>
      </form>
    </div>
  );
}
