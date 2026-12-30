import CountUp from './CountUp';
import Tick from './Tick';
import { feedback } from './progressFeedback';
import { usePop } from './usePop';

const RADIUS = 35;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const circle = { cx: 43, cy: 43, r: RADIUS, fill: 'none', strokeWidth: 8 };

const format = (number) => number.toLocaleString('en-GB');

export default function IntakeRing({ label, value, goal, unit = '', metric = 'floor', color = 'sage', size = 86, className }) {
  const { fraction, state, paint, glow } = feedback(value, goal, metric, color);
  const percent = Math.round(fraction * 100);
  const pop = usePop(state === 'hit', metric);
  // Single-letter units sit against the number ("190g", but "3 kcal")
  const suffix = unit && (/^[a-z]$/.test(unit) ? unit : ` ${unit}`);
  const said = { hit: ', goal reached', over: ', over the limit' }[state] ?? '';

  return (
    <div
      className={['satis-ring', pop && 'satis-ring--pop', className].filter(Boolean).join(' ')}
      role="img"
      aria-label={`${label}: ${format(value)} of ${format(goal)}${suffix}, ${percent}%${said}`}
    >
      <span className="satis-ring__dial" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 86 86" aria-hidden>
          <circle {...circle} stroke="var(--satis-ring-track)" />
          {fraction > 0 && (
            <circle
              {...circle}
              className="satis-ring__arc"
              strokeLinecap="round"
              strokeDasharray={`${(Math.min(1, fraction) * CIRCUMFERENCE).toFixed(1)} ${CIRCUMFERENCE.toFixed(1)}`}
              style={{ stroke: paint, filter: glow ? `drop-shadow(0 0 5px ${glow})` : undefined }}
            />
          )}
        </svg>
        <span className="satis-ring__pct">
          <span><CountUp value={percent} />%</span>
        </span>
        {state === 'hit' && <Tick className="satis-ring__tick" />}
      </span>
      <span>
        <span className="satis-ring__label" style={{ color: `var(--satis-${color})` }}>{label}</span>
        <span className="satis-ring__value">
          <CountUp value={value} />{` / ${format(goal)}${suffix}`}
        </span>
      </span>
    </div>
  );
}
