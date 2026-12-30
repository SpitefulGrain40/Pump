const WIDTH = 600;

function barColor(percent, standout) {
  if (standout) return 'var(--satis-success)';
  if (percent >= 100) return 'var(--satis-forest-bright)';
  return percent <= 60 ? 'var(--satis-sage)' : 'var(--satis-honey)';
}

export default function BarChart({ data, target, standoutIndex, height = 200 }) {
  const baseline = height - 32;
  const plotHeight = baseline - 24;
  const max = Math.max(target, ...data.map((d) => d.value)) * 1.12;
  const slot = WIDTH / data.length;
  const barWidth = slot * 0.62;
  const targetY = baseline - (target / max) * plotHeight;
  const muted = 'var(--satis-text-secondary)';

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} width="100%" style={{ display: 'block' }}>
      <line x1="0" y1={targetY} x2={WIDTH} y2={targetY} stroke="var(--satis-text)" strokeWidth="1" strokeDasharray="4,4" opacity="0.4" />
      <text x={592} y={targetY - 6} textAnchor="end" fill={muted} fontSize="10">{target} target</text>
      {data.map((datum, index) => {
        const barHeight = (datum.value / max) * plotHeight;
        const x = index * slot + (slot - barWidth) / 2;
        const y = baseline - barHeight;
        const centre = x + barWidth / 2;
        const standout = index === standoutIndex;
        return (
          // Labels repeat (M T W T F S S), so the position is the key
          <g key={index}>
            <rect x={x} y={y} width={barWidth} height={barHeight} rx="3" fill={barColor((datum.value / target) * 100, standout)} />
            {standout && <text x={centre} y={y - 8} textAnchor="middle" fill="var(--satis-success)" fontSize="13">★</text>}
            <text x={centre} y={baseline + 18} textAnchor="middle" fill={muted} fontSize="10">{datum.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
