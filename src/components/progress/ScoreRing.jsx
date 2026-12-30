import Tick from '../ui/Tick';
import { feedback } from '../ui/progressFeedback';
import { usePop } from '../ui/usePop';

const RADIUS = 25;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const circle = { cx: 30, cy: 30, r: RADIUS, fill: 'none', strokeWidth: 6 };

// Small score out of 100. Without a percent there is no arc: the figure is a
// change (Volume), not a share of anything.
export default function ScoreRing({ percent, text, color }) {
  const { state, paint, glow } = feedback(percent ?? 0, 100, 'floor', color);
  const pop = usePop(state === 'hit', 'floor');

  return (
    <span className={`relative block w-[60px] h-[60px] ${pop ? 'satis-ring--pop' : ''}`}>
      <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden className="satis-ring__dial block -rotate-90">
        <circle {...circle} stroke="var(--satis-border)" />
        {percent > 0 && (
          <circle
            {...circle}
            strokeLinecap="round"
            strokeDasharray={`${((Math.min(100, percent) / 100) * CIRCUMFERENCE).toFixed(1)} ${CIRCUMFERENCE.toFixed(1)}`}
            style={{ stroke: paint, filter: glow ? `drop-shadow(0 0 4px ${glow})` : undefined }}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-serif text-sm text-text-strong">{text}</span>
      {state === 'hit' && <Tick className="satis-ring__tick" style={{ width: 16, height: 16, right: 0, bottom: 0, fontSize: 10 }} />}
    </span>
  );
}
