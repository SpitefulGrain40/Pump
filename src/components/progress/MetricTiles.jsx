import { useState } from 'react';
import { METRICS } from '../../utils/metrics';
import { METRIC_COLORS } from '../../utils/palette';
import { readingsSince, recentChange } from '../../utils/progressCalcs';
import LineChart from './LineChart';
import { dayLabel, shortDate, timeOf, timeSpan } from './format';

const toPoint = (p) => ({ t: timeOf(p.date), value: p.value });

// Weight has no good direction when the plan is to hold it.
function changeColor(metric, intent, delta) {
  if (metric === 'weight' && intent !== 'cut' && intent !== 'bulk') return 'text-text-muted';
  return METRICS[metric].goodDirection(intent) === (delta > 0 ? 'up' : 'down') ? 'text-success' : 'text-warning';
}

function Tile({ metric, label, unit, series, intent, open, onToggle }) {
  const value = series.at(-1)?.value;
  const change = recentChange(series);
  const size = change && Math.abs(change.delta).toFixed(1);
  const moved = size && size !== '0.0';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`text-left bg-surface-light border rounded-[14px] px-3.5 py-3 transition-colors ${open ? 'border-accent' : 'border-border'}`}
    >
      <span className="flex items-center gap-2 text-xs text-text-muted">
        <span className="w-2 h-2 rounded-full" style={{ background: METRIC_COLORS[metric] }} />{label}
      </span>
      <span className="flex items-baseline justify-between gap-1.5 mt-1.5 whitespace-nowrap">
        <span className="font-serif text-[19px] text-text-strong">{value != null ? `${value.toFixed(1)}${unit}` : '--'}</span>
        {moved && (
          <span className={`text-xs font-semibold ${changeColor(metric, intent, change.delta)}`}>
            <span aria-hidden>{change.delta > 0 ? '↑' : '↓'} </span>
            <span className="sr-only">{change.delta > 0 ? 'up' : 'down'} </span>{size}
          </span>
        )}
      </span>
    </button>
  );
}

function Detail({ metric, label, unit, series, goal, manual = [], note }) {
  const [picked, setPicked] = useState(null);
  const recent = readingsSince(series, 56);
  const shown = recent.length >= 2 ? recent : series.slice(-56);

  if (shown.length < 2) {
    return <p className="text-xs text-text-muted">Not enough data yet — log more to see a trend.</p>;
  }

  const index = picked ?? shown.length - 1;
  const reading = shown[index];
  const first = shown[0].date;
  const last = shown.at(-1).date;
  const markers = manual.filter((m) => m.date >= first && m.date <= last);
  const change = recentChange(series);

  return (
    <>
      <div className="flex items-baseline justify-between gap-2.5 mb-2.5 text-[13px]">
        <span>{label}, {recent.length >= 2 ? '8 weeks' : 'latest readings'}</span>
        <span className="text-text-strong font-semibold">{dayLabel(reading.date)}: {reading.value.toFixed(1)}{unit}</span>
      </div>
      <LineChart
        points={shown.map(toPoint)}
        markers={markers.map(toPoint)}
        color={METRIC_COLORS[metric]}
        domain={[timeOf(first), timeOf(last)]}
        goal={goal}
        selected={index}
        onPick={setPicked}
        labels={[
          { t: timeOf(first), text: shortDate(first), anchor: 'start' },
          { t: timeOf(last), text: dayLabel(last), anchor: 'end' },
        ]}
        said={`${label} from ${shortDate(first)} to ${shortDate(last)}`}
      />
      <p className="text-xs text-text-muted mt-2">
        Tap a point for its reading.
        {markers.length > 0 && ` The diamond is your own or DEXA reading (${markers.at(-1).value}%).`}
        {change && ` The arrow shows the change over ${timeSpan(change.days)}.`}
        {note && ` Weight: ${note}.`}
      </p>
    </>
  );
}

// tiles: [{ metric, label, unit, series, goal, manual, note }]. Tap one to open its chart.
export default function MetricTiles({ tiles, intent }) {
  const [openMetric, setOpenMetric] = useState(null);
  const open = tiles.find((t) => t.metric === openMetric);

  return (
    <div>
      <div className="grid grid-cols-2 gap-[9px]">
        {tiles.map((t) => (
          <Tile
            key={t.metric} {...t} intent={intent} open={t === open}
            onToggle={() => setOpenMetric(t === open ? null : t.metric)}
          />
        ))}
      </div>
      {open && (
        <div className="bg-surface border border-border rounded-[14px] p-3.5 mt-[9px]">
          <Detail key={open.metric} {...open} />
        </div>
      )}
    </div>
  );
}
