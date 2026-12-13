export default function ServoPanel({ state, commands, sendCommand }) {
  const mode = state.mode || state.status?.mode || 'AUTOMATIC';
  const position = state.servo?.position || state.status?.servo || 'CLOSED';
  const emergency =
    state.status?.emergency ||
    state.servo?.emergencyOverride ||
    state.status?.condition === 'FIRE' ||
    state.status?.condition === 'GAS_LEAK';

  const openDisabled = mode !== 'MANUAL' || emergency;

  return (
    <div className="grid-2">
      <section className="glass panel">
        <h3>Servo</h3>

        <div className="mode-toggle">
          <button
            type="button"
            className={`btn ${mode === 'AUTOMATIC' ? 'active' : ''}`}
            onClick={() => sendCommand('SET_MODE_AUTOMATIC')}
          >
            Automatic
          </button>
          <button
            type="button"
            className={`btn ${mode === 'MANUAL' ? 'active' : ''}`}
            onClick={() => sendCommand('SET_MODE_MANUAL')}
          >
            Manual
          </button>
        </div>

        <div className="controls">
          <button
            type="button"
            className="btn primary"
            disabled={openDisabled}
            onClick={() => sendCommand('SERVO_OPEN')}
          >
            OPEN
          </button>
          <button type="button" className="btn" onClick={() => sendCommand('SERVO_CLOSE')}>
            CLOSE
          </button>
          <button type="button" className="btn danger" onClick={() => sendCommand('SAFETY_RESET')}>
            Reset
          </button>
        </div>

        <div className="servo-track">
          <div className={`servo-knob ${position === 'OPEN' ? 'open' : 'closed'}`} />
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            color: 'var(--ink-soft)',
            fontSize: '0.85rem',
          }}
        >
          <span>CLOSED</span>
          <strong style={{ color: emergency ? 'var(--red)' : 'var(--ink)' }}>{position}</strong>
          <span>OPEN</span>
        </div>
      </section>

      <section className="glass panel">
        <h3>Commands</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {commands.length === 0 && (
                <tr>
                  <td colSpan={3}>—</td>
                </tr>
              )}
              {commands.map((c, idx) => (
                <tr key={`${c.created_at}-${idx}`}>
                  <td className="mono">{formatTime(c.created_at)}</td>
                  <td>{c.action}</td>
                  <td>{Number(c.accepted) ? 'OK' : 'Rejected'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function formatTime(value) {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value || '');
  }
}
