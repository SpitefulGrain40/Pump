import Card from '../ui/Card';
import ProgressBar from '../ui/ProgressBar';
import { bodyFatProgress, buildFatMassSeries, recentChange } from '../../utils/progressCalcs';
import { timeSpan } from './format';

function changeText(change) {
  if (!change) return '';
  const size = Math.abs(change.delta).toFixed(1);
  if (size === '0.0') return ` · steady over ${timeSpan(change.days)}`;
  return ` · ${change.delta > 0 ? 'up' : 'down'} ${size} kg in ${timeSpan(change.days)}`;
}

function Mass({ label, value, change, className }) {
  return (
    <div className="min-w-0">
      <div className={`font-serif text-[25px] leading-none ${className}`}>
        {value.toFixed(1)}<span className="text-[13px] text-text-muted"> kg</span>
      </div>
      <div className="text-xs text-text-muted mt-1.5">{label}{changeText(change)}</div>
    </div>
  );
}

function BodyFatGoal({ bodyFat, start, goal, weight }) {
  const toLose = (weight * (bodyFat - goal)) / 100;
  return (
    <>
      <div className="flex items-baseline justify-between mb-2.5">
        <span className="text-[13px]">
          Body fat <span className="font-serif text-[17px] text-text-strong">{bodyFat.toFixed(1)}%</span>
        </span>
        <span className="text-xs text-text-muted">{toLose > 0 ? `${toLose.toFixed(1)} kg of fat to go` : 'Goal reached'}</span>
      </div>
      <ProgressBar label="Body fat goal" value={bodyFatProgress(start, bodyFat, goal)} target={100} />
      <div className="flex justify-between mt-2 text-xs text-text-muted">
        <span>Started at {start.toFixed(1)}%</span>
        <span className="text-warning">Goal {goal}%</span>
      </div>
    </>
  );
}

// Lean and fat mass as parts of the whole, with body fat against its goal underneath.
export default function CompositionBar({ weightSeries, leanSeries, bodyFatSeries, bodyFatGoal }) {
  const weight = weightSeries.at(-1)?.value;
  if (weight == null) {
    return <Card><p className="text-xs text-text-muted">Log a weigh-in to see your body composition.</p></Card>;
  }

  const bodyFat = bodyFatSeries.at(-1)?.value ?? null;
  const lean = leanSeries.at(-1)?.value ?? (bodyFat != null ? weight * (1 - bodyFat / 100) : null);
  const fat = lean != null ? Math.max(weight - lean, 0) : null;

  return (
    <Card>
      <div className="flex items-baseline justify-between mb-3.5">
        <span className="text-sm font-medium text-text-strong">Body composition</span>
        <span className="text-xs text-text-muted">{weight.toFixed(1)} kg in total</span>
      </div>

      {lean != null ? (
        <>
          <div className="flex justify-between gap-3 mb-2.5">
            <Mass label="Lean" value={lean} change={recentChange(leanSeries)} className="text-accent" />
            <div className="text-right">
              <Mass label="Fat" value={fat} change={recentChange(buildFatMassSeries(weightSeries, leanSeries))} className="text-clay-deep" />
            </div>
          </div>
          <div role="img" aria-label={`${lean.toFixed(1)} kg lean, ${fat.toFixed(1)} kg fat`} className="flex gap-[3px] h-3">
            <div className="bg-accent rounded-l-md rounded-r-xs" style={{ width: `${(lean / weight) * 100}%` }} />
            <div className="flex-1 bg-clay-deep rounded-l-xs rounded-r-md" />
          </div>
        </>
      ) : (
        <p className="text-xs text-text-muted">Log a measurement (waist, neck) to see your lean / fat split.</p>
      )}

      {bodyFat != null && (
        <div className="mt-4 pt-4 border-t border-border">
          {bodyFatGoal != null ? (
            <BodyFatGoal bodyFat={bodyFat} start={bodyFatSeries[0].value} goal={bodyFatGoal} weight={weight} />
          ) : (
            <p className="text-xs text-text-muted">Set a body-fat target in Settings to track progress to your goal.</p>
          )}
        </div>
      )}
    </Card>
  );
}
