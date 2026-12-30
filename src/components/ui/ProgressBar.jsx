import Tick from './Tick';
import { feedback } from './progressFeedback';
import { usePop } from './usePop';

export default function ProgressBar({ value, target, metric = 'floor', color = 'sage', label, height = 8, className }) {
  const { fraction, state, paint, glow } = feedback(value, target, metric, color);
  const percent = Math.round(fraction * 100);
  const width = Math.min(100, fraction * 100);
  const pop = usePop(state === 'hit', metric);
  const said = { hit: ', goal reached', over: ', over the limit' }[state] ?? '';

  return (
    <div
      className={['satis-progress__track', `satis-progress--${state}`, pop && 'satis-progress--pop', className].filter(Boolean).join(' ')}
      style={{ height }}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.min(100, percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${percent}%${said}`}
    >
      <div className="satis-progress__fill" style={{ width: `${width}%`, background: paint, boxShadow: glow ? `0 0 10px 1px ${glow}` : undefined }} />
      {state === 'hit' && <Tick className="satis-progress__tick" style={{ left: `min(${width}%, 100% - 8px)` }} />}
    </div>
  );
}
