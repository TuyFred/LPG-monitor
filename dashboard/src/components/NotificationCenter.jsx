import { useEffect, useRef, useState } from 'react';

export default function NotificationCenter({ items, onClear, onMarkRead }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const unread = items.filter((n) => !n.read).length;

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div className="notif-wrap" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        aria-label="Notifications"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) onMarkRead?.();
        }}
      >
        <span className="bell">🔔</span>
        {unread > 0 && <span className="badge-count">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel glass">
          <div className="notif-head">
            <strong>Notifications</strong>
            <button type="button" className="link-btn" onClick={onClear}>
              Clear
            </button>
          </div>
          <ul className="notif-list">
            {items.length === 0 && <li className="notif-empty">No notifications</li>}
            {items.map((n) => (
              <li key={n.id} className={`notif-item ${n.tone || 'info'}`}>
                <div className="notif-title">{n.title}</div>
                <div className="notif-body">{n.message}</div>
                <div className="notif-time">{new Date(n.ts).toLocaleString()}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
