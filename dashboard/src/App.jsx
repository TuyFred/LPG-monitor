import { useState } from 'react';
import Sidebar from './components/Sidebar';
import OverviewPanel from './components/OverviewPanel';
import SensorPanel from './components/SensorPanel';
import ServoPanel from './components/ServoPanel';
import AlarmPanel from './components/AlarmPanel';
import DevicePanel from './components/DevicePanel';
import { useSafetySocket } from './hooks/useSafetySocket';

const TITLES = {
  overview: 'Overview',
  sensors: 'Sensors',
  control: 'Control',
  alarms: 'Alarms',
  device: 'Device',
};

export default function App() {
  const [page, setPage] = useState('overview');
  const {
    connected,
    state,
    alarms,
    commands,
    analytics,
    mqSeries,
    toast,
    sendCommand,
  } = useSafetySocket();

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
      <Sidebar active={page} onSelect={setPage} online={online} />

      <main className="main">
        <header className="topbar">
          <h2>{TITLES[page]}</h2>
          <div className="chip-row">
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
        </header>

        {toast && (
          <div className={`toast toast-${toast.tone || 'info'}`} role="status">
            {toast.message}
          </div>
        )}

        {page === 'overview' && (
          <OverviewPanel state={state} mqSeries={mqSeries} analytics={analytics} />
        )}
        {page === 'sensors' && <SensorPanel state={state} mqSeries={mqSeries} />}
        {page === 'control' && (
          <ServoPanel state={state} commands={commands} sendCommand={sendCommand} />
        )}
        {page === 'alarms' && <AlarmPanel state={state} alarms={alarms} />}
        {page === 'device' && (
          <DevicePanel state={state} socketConnected={connected} />
        )}
      </main>
    </div>
  );
}
