export default function ServoPanel({ state, sendCommand }) {
  const mode = state.mode || state.status?.mode || 'AUTOMATIC';
  const position = state.servo?.position || state.status?.servo || 'CLOSED';
  const emergency =
    state.status?.emergency ||
    state.servo?.emergencyOverride ||
    state.status?.condition === 'FIRE' ||
    state.status?.condition === 'GAS_LEAK';

  const openDisabled = mode !== 'MANUAL' || emergency;

  return (
    <section className="glass panel control-panel">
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
      <div className="servo-labels">
        <span>CLOSED</span>
        <strong style={{ color: emergency ? 'var(--red)' : 'var(--ink)' }}>{position}</strong>
        <span>OPEN</span>
      </div>
    </section>
  );
}
