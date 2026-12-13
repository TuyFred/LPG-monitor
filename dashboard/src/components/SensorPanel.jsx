import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

export default function SensorPanel({ state, mqSeries }) {
  const mq2 = state.sensors?.mq2 || {};
  const mq6 = state.sensors?.mq6 || {};
  const flame = state.sensors?.flame?.detected;

  const data = {
    labels: mqSeries.labels,
    datasets: [
      {
        label: 'MQ-2',
        data: mqSeries.mq2,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59,130,246,0.12)',
        tension: 0.35,
        fill: true,
        pointRadius: 0,
      },
      {
        label: 'MQ-6',
        data: mqSeries.mq6,
        borderColor: '#f97316',
        backgroundColor: 'rgba(249,115,22,0.10)',
        tension: 0.35,
        fill: true,
        pointRadius: 0,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#64748b' } } },
    scales: {
      x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 }, grid: { color: 'rgba(148,163,184,0.15)' } },
      y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.15)' } },
    },
  };

  return (
    <>
      <div className="grid-3" style={{ marginBottom: 14 }}>
        <div className="glass panel stat">
          <div className="label">MQ-2</div>
          <div className="value">{mq2.raw ?? '—'}</div>
        </div>
        <div className="glass panel stat">
          <div className="label">MQ-6</div>
          <div className="value">{mq6.raw ?? '—'}</div>
        </div>
        <div className="glass panel stat">
          <div className="label">Flame</div>
          <div className="value" style={{ color: flame ? 'var(--red)' : 'var(--green)' }}>
            {flame ? 'DETECTED' : 'CLEAR'}
          </div>
        </div>
      </div>

      <section className="glass panel">
        <h3>Live graph</h3>
        <div className="chart-box tall">
          <Line data={data} options={options} />
        </div>
      </section>
    </>
  );
}
