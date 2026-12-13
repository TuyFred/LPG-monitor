export default function ServoPanel({ state, sendCommand }) {
  const mode = state.mode || state.status?.mode || 'AUTOMATIC';
  const isManual = mode === 'MANUAL';
  const position = state.servo?.position || state.status?.servo || 'CLOSED';
  const condition = state.status?.condition || 'UNKNOWN';
  const mq2 = state.sensors?.mq2?.raw ?? '—';
  const mq6 = state.sensors?.mq6?.raw ?? '—';
  const flame = state.sensors?.flame?.detected;
  const emergency =
    state.status?.emergency ||
    state.servo?.emergencyOverride ||
    condition === 'FIRE' ||
    condition === 'GAS_LEAK';

  const canMove = isManual && !emergency;

  return (
    <section className="glass panel control-compact">
      <div className={`cc-mode ${isManual ? 'is-manual' : 'is-auto'}`}>
        <button
          type="button"
          className={`cc-seg auto ${!isManual ? 'on' : ''}`}
          onClick={() => sendCommand('SET_MODE_AUTOMATIC')}
        >
          Auto
        </button>
        <button
          type="button"
          className={`cc-seg manual ${isManual ? 'on' : ''}`}
          onClick={() => sendCommand('SET_MODE_MANUAL')}
        >
          Manual
        </button>
      </div>

      <div className="cc-sensors">
        <div>
          <span>MQ2</span>
          <strong>{mq2}</strong>
        </div>
        <div>
          <span>MQ6</span>
          <strong>{mq6}</strong>
        </div>
        <div>
          <span>Flame</span>
          <strong className={flame ? 'bad' : 'ok'}>{flame ? 'YES' : 'NO'}</strong>
        </div>
        <div>
          <span>Status</span>
          <strong className={emergency ? 'bad' : ''}>{condition}</strong>
        </div>
      </div>

      <div className="cc-servo">
        <div className="servo-track slim">
          <div className={`servo-knob ${position === 'OPEN' ? 'open' : 'closed'}`} />
        </div>
        <div className="cc-pos">
          <span>CLOSED</span>
          <strong className={emergency ? 'bad' : ''}>{position}</strong>
          <span>OPEN</span>
        </div>
      </div>

      <div className="cc-actions">
        <button
          type="button"
          className="btn primary btn-sm"
          disabled={!canMove}
          onClick={() => sendCommand('SERVO_OPEN')}
        >
          Open
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!canMove}
          onClick={() => sendCommand('SERVO_CLOSE')}
        >
          Close
        </button>
        <button
          type="button"
          className="btn danger btn-sm"
          onClick={() => sendCommand('SAFETY_RESET')}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
