import { useState } from 'react';
import Card from '../ui/Card';
import { METRIC_COLORS } from '../../utils/palette';
import { forecastToTarget, readingsSince } from '../../utils/progressCalcs';
import LineChart from './LineChart';
import { shortDate, timeOf } from './format';

const DAY = 86400000;
const WEEKS_AHEAD = 9;

// Why there is no forecast, or null when there is one.
function missingReason({ showProjection, target, reached, word, recentCount, forecast }) {
  if (!showProjection) return 'Trend only — holding steady is the goal on maintain.';
  if (target == null) return `Set a ${word} target in Settings to see your forecast.`;
  if (reached) return `You've reached your ${word} goal. Set a new target in Settings to see another forecast.`;
  if (recentCount < 3) {
    const need = 3 - recentCount;
    return `Log ${need} more measurement${need > 1 ? 's' : ''} in the last month to project a forecast.`;
  }
  return forecast ? null : 'Your recent trend is flat or moving away from your goal — no forecast yet.';
}

function rateText(slopePerDay, unit) {
  const week = Math.abs(slopePerDay * 7);
  return `${slopePerDay < 0 ? 'losing' : 'gaining'} ${week.toFixed(week < 0.1 ? 2 : 1)}${unit} a week`;
}

// The goal's main metric over the last 8 weeks, carried forward to its target.
// direction: which way the goal lies, 'up' or 'down'.
export default function ForecastChart({ metric, label, unit, series, target, direction, showProjection }) {
  const [now] = useState(() => Date.now());
  const history = readingsSince(series, 56);
  const word = label.toLowerCase();
  const current = series.at(-1)?.value;
  const reached = target != null && current != null && (direction === 'up' ? current >= target : current <= target);
  const forecast = showProjection && target && !reached ? forecastToTarget(series, target) : null;
  const reason = missingReason({ showProjection, target, reached, word, recentCount: readingsSince(series, 28).length, forecast });

  const horizon = now + WEEKS_AHEAD * 7 * DAY;
  let projection = null;
  let hit = null;
  if (forecast && history.length) {
    const last = history.at(-1);
    const meets = forecast.interceptDate.getTime();
    if (meets <= horizon) hit = { t: meets, value: target };
    const from = timeOf(last.date);
    projection = [{ t: from, value: last.value }, hit ?? { t: horizon, value: last.value + (forecast.slope * (horizon - from)) / DAY }];
  }

  return (
    <Card>
      <div className="text-sm font-medium text-text-strong">
        {showProjection && target ? `Forecast to ${target}${unit} ${word}` : `${label} trend`}
      </div>
      {forecast && (
        <>
          <div className="font-serif text-[19px] text-text-strong mt-2">Around {shortDate(forecast.interceptDate)}</div>
          <div className="text-[13px] text-text-muted mt-0.5">
            About {forecast.weeksAway} week{forecast.weeksAway === 1 ? '' : 's'} away, {rateText(forecast.slope, unit)}
          </div>
        </>
      )}

      {history.length === 0 ? (
        <p className="text-xs text-text-muted text-center py-4">No measurements in the last 8 weeks — log one to start your trend.</p>
      ) : (
        <div className="mt-3.5">
          <LineChart
            points={history.map((p) => ({ t: timeOf(p.date), value: p.value }))}
            color={METRIC_COLORS[metric]}
            domain={[now - 56 * DAY, horizon]}
            height={150}
            goal={target}
            projection={projection}
            hit={hit}
            now={now}
            labels={[
              { t: now - 56 * DAY, text: '8 weeks ago', anchor: 'start' },
              { t: now, text: 'Today', anchor: 'middle' },
              { t: horizon, text: `In ${WEEKS_AHEAD} weeks`, anchor: 'end' },
            ]}
            said={`${label} for the last 8 weeks${forecast ? `, with a forecast reaching ${target}${unit} around ${shortDate(forecast.interceptDate)}` : ''}`}
          />
        </div>
      )}
      {reason && <p className="mt-3 px-3 py-2 rounded-lg bg-surface text-xs text-text-muted">{reason}</p>}
    </Card>
  );
}
