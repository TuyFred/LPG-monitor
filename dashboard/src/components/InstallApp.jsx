import { useEffect, useState } from 'react';

function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export default function InstallApp({ compact = false }) {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [showIos, setShowIos] = useState(false);
  const [ios] = useState(() => isIosDevice());

  useEffect(() => {
    if (isStandalone()) setInstalled(true);

    // Do not call preventDefault() — lets the browser show its install banner.
    // Still keep the event so our "Install" button can call prompt().
    const onBip = (e) => {
      setDeferred(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setShowIos(false);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (deferred && typeof deferred.prompt === 'function') {
      try {
        deferred.prompt();
        const choice = await deferred.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } catch {
        /* ignore */
      }
      setDeferred(null);
      return;
    }
    setShowIos(true);
  };

  if (installed) {
    return compact ? null : (
      <div className="install-card glass">
        <strong>App on Home Screen</strong>
      </div>
    );
  }

  return (
    <>
      <div className={compact ? 'install-inline' : 'install-card glass'}>
        {!compact && (
          <>
            <strong>Install app</strong>
            <p className="install-hint">
              {ios
                ? 'iPhone: add this site to your Home Screen'
                : 'Install for quick access like a normal app'}
            </p>
          </>
        )}
        <button type="button" className="btn primary install-btn" onClick={install}>
          {compact ? '⬇ App' : ios ? 'Add to iPhone' : 'Download App'}
        </button>
      </div>

      {showIos && (
        <div className="ios-install-overlay" role="dialog" aria-modal="true">
          <div className="ios-install-sheet">
            <h3>{ios ? 'Install on iPhone' : 'Install this app'}</h3>
            {ios ? (
              <ol className="ios-install-steps">
                <li>
                  Tap the <strong>Share</strong> button in Safari
                </li>
                <li>
                  Scroll and tap <strong>Add to Home Screen</strong>
                </li>
                <li>
                  Tap <strong>Add</strong> — open <strong>LPG Monitor</strong> from Home Screen
                </li>
              </ol>
            ) : (
              <ol className="ios-install-steps">
                <li>Open the browser menu (⋮ or Install)</li>
                <li>
                  Choose <strong>Install app</strong> / <strong>Add to Home Screen</strong>
                </li>
              </ol>
            )}
            <p className="install-hint">Works from the website — no App Store needed.</p>
            <button type="button" className="btn primary" onClick={() => setShowIos(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
