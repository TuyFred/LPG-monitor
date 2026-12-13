import { useEffect, useState } from 'react';

export default function InstallApp({ compact = false }) {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [hint, setHint] = useState('');

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) setInstalled(true);

    const onBip = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setDeferred(null);
      return;
    }

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) {
      setHint('Share → Add to Home Screen');
      return;
    }
    setHint('Use browser Install / Add to Home Screen');
  };

  if (installed) {
    return compact ? null : (
      <div className="install-card glass">
        <strong>App installed</strong>
      </div>
    );
  }

  return (
    <div className={compact ? 'install-inline' : 'install-card glass'}>
      {!compact && <strong>Get the app</strong>}
      <button type="button" className="btn primary install-btn" onClick={install}>
        {compact ? '⬇ App' : 'Download App'}
      </button>
      {hint && <p className="install-hint">{hint}</p>}
    </div>
  );
}
