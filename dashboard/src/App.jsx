import { useState } from 'react';
import Sidebar from './components/Sidebar';
import OverviewPanel from './components/OverviewPanel';
import SensorPanel from './components/SensorPanel';
import ServoPanel from './components/ServoPanel';
import AlarmPanel from './components/AlarmPanel';
import DevicePanel from './components/DevicePanel';
import RecordPanel from './components/RecordPanel';
import NotificationCenter from './components/NotificationCenter';
import InstallApp from './components/InstallApp';
import LiveClock from './components/LiveClock';
import LoginPage from './components/LoginPage';
import { NAV_ICONS } from './components/NavIcons';
import { useAuth } from './hooks/useAuth';
import { useSafetySocket } from './hooks/useSafetySocket';

const TITLES = {
  overview: 'Overview',
  sensors: 'Sensors',
  control: 'Control',
  alarms: 'Alarms',
  record: 'Record',
  device: 'Device',
};

const MOBILE_NAV = [
  { id: 'overview', label: 'Home' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'control', label: 'Control' },
  { id: 'record', label: 'Record' },
  { id: 'alarms', label: 'Alarms' },
];

export default function App() {
  const { token, user, checking, error, isAuthenticated, login, logout, setError } = useAuth();
  const [page, setPage] = useState('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    connected,
    state,
    alarms,
    commands,
    analytics,
    mqSeries,
    toast,
    notifications,
    markNotificationsRead,
    clearNotifications,
    sendCommand,
  } = useSafetySocket(isAuthenticated ? token : '');

  if (checking) {
    return (
      <div className="login-screen">
        <div className="login-aura" aria-hidden="true" />
        <div className="login-panel login-loading">Loading…</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={login} error={error} setError={setError} />;
  }

  const condition = state.status?.condition || 'UNKNOWN';
  const online = state.systemOnline && state.device?.online;

  let statusBadge = 'ok';
  if (!online) statusBadge = 'warn';
  if (condition === 'WARNING' || condition === 'SENSOR_FAULT' || condition === 'WARMUP') {
    statusBadge = 'warn';
  }
  if (condition === 'GAS_LEAK' || condition === 'FIRE' || state.status?.emergency) {
    statusBadge = 'danger';
  }

  return (
    <div className="shell">
      <Sidebar
        active={page}
        onSelect={setPage}
        online={online}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        userEmail={user?.email}
        onLogout={logout}
      />

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-btn"
              aria-label="Menu"
              onClick={() => setMenuOpen(true)}
            >
              ☰
            </button>
            <h2>{TITLES[page]}</h2>
          </div>

          <div className="topbar-right">
            <LiveClock />
            <div className="chip-row desktop-chips">
              <span className={`chip ${online ? 'ok' : 'warn'}`}>
                <span className="dot" /> ESP32
              </span>
              <span className={`chip ${state.mqttConnected ? 'ok' : 'warn'}`}>
                <span className="dot" /> MQTT
              </span>
              <span className={`chip ${connected ? 'ok' : 'warn'}`}>
                <span className="dot" /> UI
              </span>
              <span className={`chip ${statusBadge}`}>
                <span className="dot" /> {condition}
              </span>
            </div>
            <InstallApp compact />
            <NotificationCenter
              items={notifications}
              onClear={clearNotifications}
              onMarkRead={markNotificationsRead}
            />
          </div>
        </header>

        <div className="chip-row mobile-chips">
          <span className={`chip ${statusBadge}`}>
            <span className="dot" /> {condition}
          </span>
          <span className={`chip ${online ? 'ok' : 'warn'}`}>
            <span className="dot" /> ESP32
          </span>
          <span className={`chip ${state.mqttConnected ? 'ok' : 'warn'}`}>
            <span className="dot" /> MQTT
          </span>
        </div>

        {toast && (
          <div className={`toast toast-${toast.tone || 'info'}`} role="status">
            {toast.message}
          </div>
        )}

        {page === 'overview' && (
          <OverviewPanel state={state} mqSeries={mqSeries} analytics={analytics} />
        )}
        {page === 'sensors' && <SensorPanel state={state} mqSeries={mqSeries} />}
        {page === 'control' && <ServoPanel state={state} sendCommand={sendCommand} />}
        {page === 'alarms' && <AlarmPanel state={state} alarms={alarms} />}
        {page === 'record' && <RecordPanel commands={commands} alarms={alarms} />}
        {page === 'device' && (
          <DevicePanel state={state} socketConnected={connected} sendCommand={sendCommand} />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Mobile">
        {MOBILE_NAV.map((item) => {
          const Ico = NAV_ICONS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-item ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
            >
              <span className="bottom-ico">
                <Ico className="bottom-svg" />
              </span>
              <small>{item.label}</small>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
