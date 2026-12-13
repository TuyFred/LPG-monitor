const STATES = ['NORMAL', 'WARNING', 'GAS_LEAK', 'FIRE'];

export default function AlarmPanel({ state, alarms }) {
  const current = state.status?.condition || 'UNKNOWN';

  return (
    <>
      <div className="metric-cards" style={{ marginBottom: 14 }}>
        {STATES.map((key, i) => {
          const active = current === key;
          const cls = ['m1', 'm2', 'm3', 'm4'][i];
          return (
            <div
              key={key}
              className={`metric-card ${cls}`}
              style={{
                opacity: active ? 1 : 0.7,
                outline: active ? '2px solid rgba(30,58,95,0.25)' : 'none',
              }}
            >
              <div className="label">{key}</div>
              <div className="value" style={{ fontSize: '1.25rem' }}>
                {active ? 'ACTIVE' : 'Idle'}
              </div>
            </div>
          );
        })}
      </div>

      <section className="glass panel">
        <h3>History</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Severity</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {alarms.length === 0 && (
                <tr>
                  <td colSpan={4}>—</td>
                </tr>
              )}
              {alarms.map((a, idx) => (
                <tr key={`${a.id || a.ts}-${idx}`}>
                  <td className="mono">{formatTime(a.created_at || a.ts)}</td>
                  <td>{a.type}</td>
                  <td>{a.severity}</td>
                  <td>{a.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function formatTime(value) {
  if (value == null) return '—';
  if (typeof value === 'number') {
    return new Date(value * (value < 2e10 ? 1000 : 1)).toLocaleString();
  }
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}
