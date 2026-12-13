export default function RecordPanel({ commands, alarms }) {
  return (
    <div className="grid-2">
      <section className="glass panel">
        <h3>Commands</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Result</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {commands.length === 0 && (
                <tr>
                  <td colSpan={4}>—</td>
                </tr>
              )}
              {commands.map((c, idx) => (
                <tr key={`cmd-${c.created_at}-${idx}`}>
                  <td className="mono">{formatTime(c.created_at)}</td>
                  <td>{c.action}</td>
                  <td>
                    <span className={`pill ${Number(c.accepted) ? 'ok' : 'bad'}`}>
                      {Number(c.accepted) ? 'OK' : 'Rejected'}
                    </span>
                  </td>
                  <td>{c.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass panel">
        <h3>Alarms</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              {alarms.length === 0 && (
                <tr>
                  <td colSpan={3}>—</td>
                </tr>
              )}
              {alarms.map((a, idx) => (
                <tr key={`al-${a.id || a.ts}-${idx}`}>
                  <td className="mono">{formatTime(a.created_at || a.ts)}</td>
                  <td>{a.type}</td>
                  <td>{a.severity}</td>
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
