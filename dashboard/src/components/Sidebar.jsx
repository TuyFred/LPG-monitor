import InstallApp from './InstallApp';
import { NAV_ICONS, IconLogout } from './NavIcons';

const ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'control', label: 'Control' },
  { id: 'alarms', label: 'Alarms' },
  { id: 'record', label: 'Record' },
  { id: 'device', label: 'Device' },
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
      {open && (
        <button type="button" className="sidebar-backdrop" aria-label="Close menu" onClick={onClose} />
      )}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <img className="logo-img" src="/icons/icon-192.png" alt="" />
          <div>
            <h1>LPG Monitor</h1>
            <p className={online ? 'status-on' : 'status-off'}>{online ? 'Online' : 'Offline'}</p>
          </div>
        </div>

        <ul className="nav-list">
          {ITEMS.map((item) => {
            const Ico = NAV_ICONS[item.id];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`nav-item ${active === item.id ? 'active' : ''}`}
                  onClick={() => {
                    onSelect(item.id);
                    onClose?.();
                  }}
                >
                  <span className="nav-ico">
                    <Ico className="nav-svg" />
                  </span>
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="sidebar-actions">
          <InstallApp />
          <div className="sidebar-user-card">
            <div className="sidebar-user-meta">
              <span className="sidebar-user-label">Signed in</span>
              <span className="sidebar-user-email" title={userEmail || 'User'}>
                {userEmail || 'User'}
              </span>
            </div>
            <button type="button" className="logout-btn" onClick={onLogout}>
              <IconLogout className="logout-svg" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
