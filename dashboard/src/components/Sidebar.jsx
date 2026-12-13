import InstallApp from './InstallApp';

const ITEMS = [
  { id: 'overview', label: 'Overview', ico: '◉' },
  { id: 'sensors', label: 'Sensors', ico: '◍' },
  { id: 'control', label: 'Control', ico: '◎' },
  { id: 'alarms', label: 'Alarms', ico: '⚠' },
  { id: 'record', label: 'Record', ico: '☰' },
  { id: 'device', label: 'Device', ico: '⌁' },
];

export default function Sidebar({
  active,
  onSelect,
  online,
  open,
  onClose,
  userEmail,
  onLogout,
}) {
  return (
    <>
      {open && <button type="button" className="sidebar-backdrop" aria-label="Close menu" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <img className="logo-img" src="/icons/icon-192.png" alt="" />
          <div>
            <h1>LPG Monitor</h1>
            <p>{online ? 'Online' : 'Offline'}</p>
          </div>
        </div>

        <ul className="nav-list">
          {ITEMS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`nav-item ${active === item.id ? 'active' : ''}`}
                onClick={() => {
                  onSelect(item.id);
                  onClose?.();
                }}
              >
                <span className="nav-ico">{item.ico}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="sidebar-actions">
          <InstallApp />
          <div className="sidebar-user">
            <span>{userEmail || 'User'}</span>
            <button type="button" className="btn btn-sm danger" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
