import { useEffect, useState } from 'react';

const TZ = 'Africa/Kigali';

function formatKigali(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: 'short',
  }).format(now);

  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  return { date, time };
}

export default function LiveClock() {
  const [clock, setClock] = useState(() => formatKigali());

  useEffect(() => {
    const id = setInterval(() => setClock(formatKigali()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="live-clock" title="Kigali time (CAT)">
      <span className="live-clock-label">Kigali</span>
      <span className="live-clock-sep" />
      <strong className="live-clock-time">{clock.time}</strong>
      <span className="live-clock-date">{clock.date}</span>
    </div>
  );
}
