import { useEffect, useMemo, useState } from 'react';

function detectPlatform() {
  if (typeof navigator === 'undefined') {
    return { ios: false, android: false, desktop: true, label: 'Desktop' };
  }
  const ua = navigator.userAgent || '';
  const ios = /iphone|ipad|ipod/i.test(ua);
  const android = /android/i.test(ua);
  return {
    ios,
    android,
    desktop: !ios && !android,
    label: ios ? 'iPhone' : android ? 'Android' : 'Desktop',
  };
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export default function InstallApp({ compact = false }) {
  const platform = useMemo(() => detectPlatform(), []);
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(() =>
    platform.ios ? 'ios' : platform.android ? 'android' : 'android'
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isStandalone()) setInstalled(true);

    const onBip = (e) => {
      // Keep event for our Install button; browser may still show its banner
      setDeferred(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const runAndroidInstall = async () => {
    if (deferred && typeof deferred.prompt === 'function') {
      setBusy(true);
      try {
        deferred.prompt();
        const choice = await deferred.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } catch {
        setOpen(true);
        setTab('android');
      } finally {
        setDeferred(null);
        setBusy(false);
      }
      return;
    }
    setTab('android');
    setOpen(true);
  };

  const onPrimaryClick = () => {
    if (platform.ios) {
      setTab('ios');
      setOpen(true);
      return;
    }
    if (platform.android) {
      runAndroidInstall();
      return;
    }
    // Desktop: prefer Chrome install prompt, else show both guides
    if (deferred) runAndroidInstall();
    else {
      setTab('android');
      setOpen(true);
    }
  };

  const primaryLabel = compact
    ? platform.ios
      ? 'iPhone'
      : platform.android
        ? 'Android'
        : 'Install'
    : platform.ios
      ? 'Install on iPhone'
      : platform.android
        ? deferred
          ? 'Install on Android'
          : 'How to install (Android)'
        : deferred
          ? 'Install app'
          : 'Install guide';

  if (installed) {
    return compact ? null : (
      <div className="install-card glass install-done">
        <span className="install-badge ok">Installed</span>
        <strong>LPG Monitor is on your Home Screen</strong>
        <p className="install-hint">Open it like a normal app anytime.</p>
      </div>
    );
  }

  return (
    <>
      <div className={compact ? 'install-inline' : 'install-card glass'}>
        {!compact && (
          <>
            <div className="install-card-top">
              <strong>Get the app</strong>
              <span className={`install-platform-pill ${platform.ios ? 'ios' : platform.android ? 'android' : 'desk'}`}>
                {platform.label}
              </span>
            </div>
            <p className="install-hint">
              {platform.ios
                ? 'iPhone / iPad — use Safari → Share → Add to Home Screen'
                : platform.android
                  ? 'Android — one tap install in Chrome (or follow the short guide)'
                  : 'Works on Android Chrome and iPhone Safari — no App Store / Play Store'}
            </p>
            <div className="install-actions">
              <button
                type="button"
                className={`btn primary install-btn ${platform.ios ? 'ios' : 'android'}`}
                onClick={onPrimaryClick}
                disabled={busy}
              >
                {busy ? 'Opening…' : primaryLabel}
              </button>
              {!platform.ios && (
                <button
                  type="button"
                  className="btn install-btn-secondary"
                  onClick={() => {
                    setTab('ios');
                    setOpen(true);
                  }}
                >
                  iPhone steps
                </button>
              )}
              {platform.ios && (
                <button
                  type="button"
                  className="btn install-btn-secondary"
                  onClick={() => {
                    setTab('android');
                    setOpen(true);
                  }}
                >
                  Android steps
                </button>
              )}
            </div>
          </>
        )}
        {compact && (
          <button
            type="button"
            className={`btn primary install-btn compact ${platform.ios ? 'ios' : 'android'}`}
            onClick={onPrimaryClick}
            aria-label="Install app"
          >
            ⬇ {primaryLabel}
          </button>
        )}
      </div>

      {open && (
        <div
          className="install-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="install-sheet">
            <header className="install-sheet-head">
              <div>
                <p className="install-kicker">LPG Monitor</p>
                <h3 id="install-title">Install on your phone</h3>
              </div>
              <button type="button" className="install-close" onClick={() => setOpen(false)} aria-label="Close">
                ×
              </button>
            </header>

            <div className="install-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'android'}
                className={`install-tab android ${tab === 'android' ? 'on' : ''}`}
                onClick={() => setTab('android')}
              >
                Android
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'ios'}
                className={`install-tab ios ${tab === 'ios' ? 'on' : ''}`}
                onClick={() => setTab('ios')}
              >
                iPhone
              </button>
            </div>

            {tab === 'android' ? (
              <div className="install-body" role="tabpanel">
                <p className="install-lead">
                  Use <strong>Chrome</strong> on Android. No Google Play needed.
                </p>
                {deferred ? (
                  <button
                    type="button"
                    className="btn primary install-btn"
                    onClick={runAndroidInstall}
                    disabled={busy}
                  >
                    {busy ? 'Opening install…' : 'Install now'}
                  </button>
                ) : (
                  <ol className="install-steps">
                    <li>
                      Open this site in <strong>Chrome</strong>
                    </li>
                    <li>
                      Tap the <strong>⋮</strong> menu (top right)
                    </li>
                    <li>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>
                    </li>
                    <li>
                      Tap <strong>Install</strong> — launch <strong>LPG Monitor</strong> from your apps
                    </li>
                  </ol>
                )}
                <p className="install-hint">
                  Tip: if you do not see Install, wait a few seconds or refresh, then open ⋮ again.
                </p>
              </div>
            ) : (
              <div className="install-body" role="tabpanel">
                <p className="install-lead">
                  Use <strong>Safari</strong> on iPhone / iPad (not Chrome). No App Store needed.
                </p>
                <ol className="install-steps">
                  <li>
                    Open <strong>https://dashboard-wine-psi.vercel.app</strong> in <strong>Safari</strong>
                  </li>
                  <li>
                    Tap the <strong>Share</strong> button{' '}
                    <span className="install-share-ico" aria-hidden="true">
                      ⎋
                    </span>
                  </li>
                  <li>
                    Scroll and tap <strong>Add to Home Screen</strong>
                  </li>
                  <li>
                    Tap <strong>Add</strong> — open the new <strong>LPG Monitor</strong> icon
                  </li>
                </ol>
                <p className="install-hint">
                  Chrome on iPhone cannot install Home Screen apps the same way — use Safari.
                </p>
              </div>
            )}

            <footer className="install-sheet-foot">
              <button type="button" className="btn primary" onClick={() => setOpen(false)}>
                Done
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
