export default function ServoPanel({ state, sendCommand }) {
  const mode = state.mode || state.status?.mode || 'AUTOMATIC';
  const isManual = mode === 'MANUAL';
  const isAuto = !isManual;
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
  const mqttOk = state.mqttConnected;
  const online = state.systemOnline && state.device?.online;

  const canMove = isManual && !emergency;

  const setAuto = () => sendCommand('SET_MODE_AUTOMATIC');
  const setManual = () => sendCommand('SET_MODE_MANUAL');

  return (
    <section className="glass panel control-compact">
      <div className="cc-head">
        <strong>Control</strong>
        <span className={`cc-link ${mqttOk && online ? 'ok' : 'warn'}`}>
          {mqttOk && online ? 'Live' : mqttOk ? 'MQTT only' : 'Connecting…'}
        </span>
      </div>

      <div className={`cc-mode ${isManual ? 'is-manual' : 'is-auto'}`}>
        <button
          type="button"
          className={`cc-seg auto ${isAuto ? 'on' : ''}`}
          onClick={setAuto}
          aria-pressed={isAuto}
        >
          Auto
        </button>
        <button
          type="button"
          className={`cc-seg manual ${isManual ? 'on' : ''}`}
          onClick={setManual}
          aria-pressed={isManual}
        >
          Manual
        </button>
      </div>

      <p className="cc-hint">
        {isAuto
          ? 'Automatic: ESP32 closes the demo servo on warning / gas / fire. Open/Close buttons are locked.'
          : emergency
            ? 'Manual: Open locked while emergency is active. Use Reset when air is safe.'
            : 'Manual: you may Open or Close the demo servo. Emergency still forces CLOSED.'}
      </p>

      <div className="cc-sensors">
        <div>
          <span>Smoke</span>
          <strong>{mq2}</strong>
        </div>
        <div>
          <span>Gas</span>
          <strong>{mq6}</strong>
        </div>
        <div>
          <span>Fire</span>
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
          <strong className={emergency ? 'bad' : ''}>
            {position}
            {isAuto ? ' · AUTO' : ' · MANUAL'}
          </strong>
          <span>OPEN</span>
        </div>
      </div>

      <div className="cc-actions">
        <button
          type="button"
          className="btn primary btn-sm"
          disabled={!canMove}
          title={
            isAuto
              ? 'Switch to Manual to open'
              : emergency
                ? 'Blocked during emergency'
                : 'Open demo servo'
          }
          onClick={() => sendCommand('SERVO_OPEN')}
        >
          Open
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!canMove}
          title={isAuto ? 'Switch to Manual to close' : 'Close demo servo'}
          onClick={() => sendCommand('SERVO_CLOSE')}
        >
          Close
        </button>
        <button
          type="button"
          className="btn danger btn-sm"
          title="Clear emergency when sensors are safe"
          onClick={() => sendCommand('SAFETY_RESET')}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
