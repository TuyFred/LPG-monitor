import { useEffect, useMemo, useState } from 'react';

function asNum(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export default function DevicePanel({ state, socketConnected, sendCommand }) {
  const device = state.device || {};
  const cal = state.calibration || {};
  const mq2Live = state.sensors?.mq2?.raw;
  const mq6Live = state.sensors?.mq6?.raw;
  const mq2Ok = state.sensors?.mq2?.valid !== false && mq2Live != null;
  const mq6Ok = state.sensors?.mq6?.valid !== false && mq6Live != null && Number(mq6Live) > 20;
  const sensorFault = Boolean(state.status?.sensorFault);

  const [form, setForm] = useState({
    mq2Warn: 1400,
    mq2Alarm: 2200,
    mq6Warn: 1400,
    mq6Alarm: 2200,
    buzzerHz: 3000,
  });

  useEffect(() => {
    setForm({
      mq2Warn: asNum(cal.mq2Warn, 1400),
      mq2Alarm: asNum(cal.mq2Alarm, 2200),
      mq6Warn: asNum(cal.mq6Warn, 1400),
      mq6Alarm: asNum(cal.mq6Alarm, 2200),
      buzzerHz: asNum(cal.buzzerHz, 3000),
    });
  }, [cal.mq2Warn, cal.mq2Alarm, cal.mq6Warn, cal.mq6Alarm, cal.buzzerHz]);

  const hints = useMemo(() => {
    const notes = [];
    if (mq2Live != null && Number(mq2Live) > 0) {
      notes.push(`MQ2 idle ≈ ${mq2Live} — warn should sit above idle`);
    }
    if (mq6Live != null && Number(mq6Live) <= 20) {
      notes.push('MQ6 reads ~0 — check wiring / 5V heater / GPIO35');
    }
    if (sensorFault) notes.push('Sensor fault flagged by ESP32');
    return notes;
  }, [mq2Live, mq6Live, sensorFault]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const bump = (key, delta) => {
    setForm((prev) => ({
      ...prev,
      [key]: Math.max(50, Math.min(4000, asNum(prev[key], 0) + delta)),
    }));
  };

  const suggestFromLive = () => {
    const mq2 = asNum(mq2Live, 240);
    const mq6 = asNum(mq6Live, 240);
    const base2 = mq2 <= 20 ? 400 : mq2;
    const base6 = mq6 <= 20 ? base2 : mq6;
    setForm({
      mq2Warn: Math.min(3900, Math.round(base2 + 200)),
      mq2Alarm: Math.min(4000, Math.round(base2 + 500)),
      mq6Warn: Math.min(3900, Math.round(base6 + 200)),
      mq6Alarm: Math.min(4000, Math.round(base6 + 500)),
      buzzerHz: form.buzzerHz || 3000,
    });
  };

  const saveThresholds = () => {
    const mq2Warn = asNum(form.mq2Warn, 1400);
    const mq2Alarm = Math.max(mq2Warn + 50, asNum(form.mq2Alarm, 2200));
    const mq6Warn = asNum(form.mq6Warn, 1400);
    const mq6Alarm = Math.max(mq6Warn + 50, asNum(form.mq6Alarm, 2200));
    const buzzerHz = Math.max(500, Math.min(6000, asNum(form.buzzerHz, 3000)));
    sendCommand('SET_THRESHOLDS', {
      mq2Warn,
      mq2Alarm,
      mq6Warn,
      mq6Alarm,
      buzzerHz,
    });
  };

  return (
    <div className="device-layout">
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
              <span>Firmware</span>
              <strong>{device.firmware || '—'}</strong>
            </li>
            <li>
              <span>Sensors</span>
              <strong>
                MQ2 {mq2Ok ? mq2Live : 'FAULT'} · MQ6 {mq6Ok ? mq6Live : 'FAULT'}
              </strong>
            </li>
          </ul>
        </section>
      </div>

      <section className="glass panel cal-panel">
        <h3>Detection levels</h3>
        <p className="hint">
          Set warn / alarm ADC levels for capture. Save writes to ESP32 flash. Your live MQ2≈
          {mq2Live ?? '—'} · MQ6≈{mq6Live ?? '—'}.
        </p>

        {hints.length > 0 && (
          <ul className="cal-alerts">
            {hints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}

        <div className="cal-grid">
          <ThresholdRow
            label="MQ2 smoke warn"
            value={form.mq2Warn}
            live={mq2Live}
            onChange={(v) => setField('mq2Warn', v)}
            onBump={(d) => bump('mq2Warn', d)}
          />
          <ThresholdRow
            label="MQ2 smoke alarm"
            value={form.mq2Alarm}
            live={mq2Live}
            onChange={(v) => setField('mq2Alarm', v)}
            onBump={(d) => bump('mq2Alarm', d)}
          />
          <ThresholdRow
            label="MQ6 gas warn"
            value={form.mq6Warn}
            live={mq6Live}
            onChange={(v) => setField('mq6Warn', v)}
            onBump={(d) => bump('mq6Warn', d)}
          />
          <ThresholdRow
            label="MQ6 gas alarm"
            value={form.mq6Alarm}
            live={mq6Live}
            onChange={(v) => setField('mq6Alarm', v)}
            onBump={(d) => bump('mq6Alarm', d)}
          />
          <ThresholdRow
            label="Buzzer Hz"
            value={form.buzzerHz}
            live={null}
            min={500}
            max={6000}
            step={100}
            bumpStep={200}
            onChange={(v) => setField('buzzerHz', v)}
            onBump={(d) =>
              setForm((prev) => ({
                ...prev,
                buzzerHz: Math.max(500, Math.min(6000, asNum(prev.buzzerHz, 3000) + d)),
              }))
            }
          />
        </div>

        <div className="cal-actions">
          <button type="button" className="btn btn-sm" onClick={suggestFromLive}>
            Suggest from live
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendCommand('TEST_BUZZER')}>
            Test buzzer
          </button>
          <button type="button" className="btn primary btn-sm" onClick={saveThresholds}>
            Save to ESP32
          </button>
        </div>
      </section>
    </div>
  );
}

function ThresholdRow({
  label,
  value,
  live,
  onChange,
  onBump,
  min = 50,
  max = 4000,
  step = 10,
  bumpStep = 50,
}) {
  return (
    <div className="cal-row">
      <div className="cal-label">
        <strong>{label}</strong>
        {live != null && <span>live {live}</span>}
      </div>
      <div className="cal-controls">
        <button type="button" className="btn btn-sm" onClick={() => onBump(-bumpStep)}>
          −
        </button>
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="btn btn-sm" onClick={() => onBump(bumpStep)}>
          +
        </button>
      </div>
    </div>
  );
}
