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

  // Open / Close ONLY in Manual mode (ESP32 + backend enforce the same rule)
  const canOpen = isManual && !emergency;
  const canClose = isManual;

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
          onClick={() => sendCommand('SET_MODE_AUTOMATIC')}
          aria-pressed={isAuto}
        >
          Auto
        </button>
        <button
          type="button"
          className={`cc-seg manual ${isManual ? 'on' : ''}`}
          onClick={() => sendCommand('SET_MODE_MANUAL')}
          aria-pressed={isManual}
        >
          Manual
        </button>
      </div>

      <p className="cc-hint">
        {isAuto
          ? 'Auto: OPEN when safe → CLOSED instantly on fire / smoke / gas detect.'
          : emergency
            ? 'Manual: Close available. Open locked until Reset (air must be safe).'
            : 'Manual: Open and Close available. Detect still forces CLOSE.'}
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

      <div className={`cc-actions ${isAuto ? 'cc-actions-locked' : ''}`}>
        <button
          type="button"
          className="btn primary btn-sm"
          disabled={!canOpen}
          title={
            isAuto
              ? 'Only in Manual mode'
              : emergency
                ? 'Open blocked during emergency'
                : 'Open demo servo'
          }
          onClick={() => {
            if (!canOpen) return;
            sendCommand('SERVO_OPEN');
          }}
        >
          Open
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!canClose}
          title={isAuto ? 'Only in Manual mode' : 'Close demo servo'}
          onClick={() => {
            if (!canClose) return;
            sendCommand('SERVO_CLOSE');
          }}
        >
          Close
        </button>
        <button
          type="button"
          className="btn danger btn-sm"
          title="Clear emergency latch when air is safe (no flame / high gas)"
          onClick={() => sendCommand('SAFETY_RESET')}
        >
          Reset
        </button>
      </div>

      {emergency && (
        <p className="cc-lock-note">
          Emergency on — tap <strong>Reset</strong> when smoke/gas/fire are clear
        </p>
      )}

      {isAuto && (
        <p className="cc-lock-note">Open / Close → switch to <strong>Manual</strong></p>
      )}
    </section>
  );
}
