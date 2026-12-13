import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function OverviewPanel({ state, mqSeries }) {
  const condition = state.status?.condition || 'UNKNOWN';
  const mode = state.mode || state.status?.mode || 'AUTOMATIC';
  const servo = state.servo?.position || state.status?.servo || 'CLOSED';
  const online = state.systemOnline && state.device?.online;
  const emergency = state.status?.emergency || condition === 'FIRE' || condition === 'GAS_LEAK';

  const mq2 = Number(state.sensors?.mq2?.raw) || 0;
  const mq6 = Number(state.sensors?.mq6?.raw) || 0;
  const flame = state.sensors?.flame?.detected ? 1 : 0;

  const recent2 = (mqSeries?.mq2 || []).slice(-6);
  const recent6 = (mqSeries?.mq6 || []).slice(-6);
  const labels =
    recent2.length || recent6.length
      ? Array.from({ length: Math.max(recent2.length, recent6.length) }, (_, i) => `${i + 1}`)
      : ['MQ-2', 'MQ-6', 'Flame'];

  const barData =
    recent2.length || recent6.length
      ? {
          labels,
          datasets: [
            {
              label: 'MQ-2',
              data: recent2,
              backgroundColor: '#3b82f6',
              borderRadius: 8,
              barPercentage: 0.55,
            },
            {
              label: 'MQ-6',
              data: recent6,
              backgroundColor: '#f97316',
              borderRadius: 8,
              barPercentage: 0.55,
            },
          ],
        }
      : {
          labels,
          datasets: [
            {
              label: 'Reading',
              data: [mq2, mq6, flame],
              backgroundColor: ['#3b82f6', '#f97316', flame ? '#ef4444' : '#22c55e'],
              borderRadius: 8,
              barPercentage: 0.5,
            },
          ],
        };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: Boolean(recent2.length || recent6.length),
        labels: { color: '#64748b', boxWidth: 10, font: { size: 11 } },
      },
    },
    scales: {
      x: {
        ticks: { color: '#94a3b8', font: { size: 11 } },
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: { color: '#94a3b8', font: { size: 11 } },
        grid: { color: 'rgba(148,163,184,0.18)' },
      },
    },
  };

  return (
    <>
      {emergency && <div className="alert">EMERGENCY — servo CLOSED</div>}

      <div className="metric-cards" style={{ marginBottom: 14 }}>
        <div className="metric-card m1">
          <div className="label">Condition</div>
          <div className="value">{condition}</div>
        </div>
        <div className="metric-card m2">
          <div className="label">Mode</div>
          <div className="value">{mode === 'MANUAL' ? 'Manual' : 'Auto'}</div>
        </div>
        <div className="metric-card m3">
          <div className="label">Servo</div>
          <div className="value">{servo}</div>
        </div>
        <div className="metric-card m4">
          <div className="label">ESP32</div>
          <div className="value">{online ? 'Online' : 'Offline'}</div>
        </div>
      </div>

      <section className="glass panel">
        <h3>Sensors</h3>
        <div className="chart-box" style={{ height: 180 }}>
          <Bar data={barData} options={barOptions} />
        </div>
      </section>
    </>
  );
}
