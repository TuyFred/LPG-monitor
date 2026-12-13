import { useMemo, useState } from 'react';

const PAGE_SIZE = 10;

export default function RecordPanel({ commands, alarms }) {
  const [tab, setTab] = useState('commands');
  const [page, setPage] = useState(1);

  const rows = tab === 'commands' ? commands : alarms;
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const slice = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
  }, [rows, safePage]);

  const switchTab = (next) => {
    setTab(next);
    setPage(1);
  };

  return (
    <section className="glass panel record-panel">
      <div className="record-tabs">
        <button
          type="button"
          className={`record-tab ${tab === 'commands' ? 'on' : ''}`}
          onClick={() => switchTab('commands')}
        >
          Commands
          <span className="record-count">{commands.length}</span>
        </button>
        <button
          type="button"
          className={`record-tab ${tab === 'alarms' ? 'on' : ''}`}
          onClick={() => switchTab('alarms')}
        >
          Alarms
          <span className="record-count">{alarms.length}</span>
        </button>
      </div>

      <div className="record-list">
        {slice.length === 0 && <div className="record-empty">No records</div>}

        {tab === 'commands' &&
          slice.map((c, idx) => (
            <article key={`cmd-${c.id || c.created_at}-${idx}`} className="record-card">
              <div className="record-card-top">
                <strong className="record-action">{shortAction(c.action)}</strong>
                <span className={`pill ${Number(c.accepted) ? 'ok' : 'bad'}`}>
                  {Number(c.accepted) ? 'OK' : 'Rejected'}
                </span>
              </div>
              <div className="record-meta mono">{formatTime(c.created_at)}</div>
              <div className="record-reason">{c.reason || '—'}</div>
            </article>
          ))}

        {tab === 'alarms' &&
          slice.map((a, idx) => (
            <article
              key={`al-${a.id || a.ts}-${idx}`}
              className={`record-card alarm ${severityClass(a.severity)}`}
            >
              <div className="record-card-top">
                <strong className="record-action">{a.type}</strong>
                <span className={`pill ${severityClass(a.severity)}`}>{a.severity || 'INFO'}</span>
              </div>
              <div className="record-meta mono">{formatTime(a.created_at || a.ts)}</div>
              {a.message && <div className="record-reason">{a.message}</div>}
            </article>
          ))}
      </div>

      <div className="record-pager">
        <button
          type="button"
          className="btn btn-sm"
          disabled={safePage <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Prev
        </button>
        <span className="record-page-label">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={safePage >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          Next
        </button>
      </div>
    </section>
  );
}

function shortAction(action) {
  return String(action || '')
    .replace(/^SERVO_/, '')
    .replace(/^SET_MODE_/, '')
    .replace(/^SAFETY_/, '');
}

function severityClass(severity) {
  const s = String(severity || '').toUpperCase();
  if (s === 'CRITICAL') return 'bad';
  if (s === 'WARNING') return 'warn';
  return 'ok';
}

function formatTime(value) {
  try {
    return new Date(value).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return String(value || '');
  }
}
