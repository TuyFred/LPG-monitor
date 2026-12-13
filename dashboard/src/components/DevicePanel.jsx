export default function DevicePanel({ state, socketConnected }) {
  const device = state.device || {};
  const mq2Ok = state.sensors?.mq2?.valid !== false && state.sensors?.mq2?.raw != null;
  const mq6Ok = state.sensors?.mq6?.valid !== false && state.sensors?.mq6?.raw != null;

  return (
    <div className="grid-2">
      <section className="glass panel">
        <h3>Links</h3>
        <div className="grid-3">
          <div className="stat">
            <div className="label">ESP32</div>
            <div
              className="value"
              style={{ color: device.online ? 'var(--green)' : 'var(--red)', fontSize: '1.05rem' }}
            >
              {device.online ? 'On' : 'Off'}
            </div>
          </div>
          <div className="stat">
            <div className="label">MQTT</div>
            <div
              className="value"
              style={{
                color: state.mqttConnected ? 'var(--green)' : 'var(--amber)',
                fontSize: '1.05rem',
              }}
            >
              {state.mqttConnected ? 'Up' : 'Down'}
            </div>
          </div>
          <div className="stat">
            <div className="label">UI</div>
            <div
              className="value"
              style={{
                color: socketConnected ? 'var(--green)' : 'var(--amber)',
                fontSize: '1.05rem',
              }}
            >
              {socketConnected ? 'Live' : '…'}
            </div>
          </div>
        </div>
      </section>

      <section className="glass panel">
        <h3>Info</h3>
        <ul className="legend-list">
          <li>
            <span>ID</span>
            <strong>{device.id || '—'}</strong>
          </li>
          <li>
            <span>IP</span>
            <strong>{device.ip || '—'}</strong>
          </li>
          <li>
            <span>RSSI</span>
            <strong>{device.rssi ?? '—'} dBm</strong>
          </li>
          <li>
            <span>Uptime</span>
            <strong>{device.uptimeSec ?? '—'} s</strong>
          </li>
          <li>
            <span>Updated</span>
            <strong>{state.lastUpdate ? new Date(state.lastUpdate).toLocaleString() : '—'}</strong>
          </li>
          <li>
            <span>Sensors</span>
            <strong>
              MQ2 {mq2Ok ? 'OK' : '—'} · MQ6 {mq6Ok ? 'OK' : '—'}
            </strong>
          </li>
        </ul>
      </section>
    </div>
  );
}
