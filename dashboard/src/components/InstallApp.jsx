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

/** Compact install — detect iPhone / Android, one Download button, no long text */
export default function InstallApp({ compact = false }) {
  const platform = useMemo(() => detectPlatform(), []);
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isStandalone()) setInstalled(true);

    const onBip = (e) => setDeferred(e);
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setSheet(false);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const download = async () => {
    if (platform.ios) {
      setSheet(true);
      return;
    }

    if (deferred && typeof deferred.prompt === 'function') {
      setBusy(true);
      try {
        deferred.prompt();
        const choice = await deferred.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } catch {
        setSheet(true);
      } finally {
        setDeferred(null);
        setBusy(false);
      }
      return;
    }

    setSheet(true);
  };

  if (installed) {
    return compact ? null : (
      <div className="install-mini">
        <span className="install-badge ok">App installed</span>
      </div>
    );
  }

  const btnLabel = busy
    ? '…'
    : platform.ios
      ? 'Download · iPhone'
      : platform.android
        ? 'Download · Android'
        : 'Download app';

  return (
    <>
      <div className={compact ? 'install-inline' : 'install-mini'}>
        <button
          type="button"
          className={`btn primary install-btn ${platform.ios ? 'ios' : 'android'}${compact ? ' compact' : ''}`}
          onClick={download}
          disabled={busy}
          aria-label={`Download app for ${platform.label}`}
        >
          ⬇ {btnLabel}
        </button>
      </div>

      {sheet && (
        <div
          className="install-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheet(false);
          }}
        >
          <div className="install-sheet install-sheet-mini">
            <div className="install-sheet-head">
              <h3>{platform.ios ? 'iPhone' : platform.android ? 'Android' : 'Install'}</h3>
              <button type="button" className="install-close" onClick={() => setSheet(false)} aria-label="Close">
                ×
              </button>
            </div>

            {platform.ios ? (
              <p className="install-one-line">
                Safari → <strong>Share</strong> → <strong>Add to Home Screen</strong>
              </p>
            ) : platform.android ? (
              <p className="install-one-line">
                Chrome → <strong>⋮</strong> → <strong>Install app</strong>
              </p>
            ) : (
              <p className="install-one-line">
                Phone: open this site on <strong>Android Chrome</strong> or <strong>iPhone Safari</strong>
              </p>
            )}

            <button type="button" className="btn primary" onClick={() => setSheet(false)}>
              OK
            </button>
          </div>
        </div>
      )}
    </>
  );
}
