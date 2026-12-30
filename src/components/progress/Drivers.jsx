import { useState } from 'react';
import { format, subDays } from 'date-fns';
import Card from '../ui/Card';
import { METRIC_COLORS, PALETTE } from '../../utils/palette';
import { monthlyConsistencyChange, rollingConsistency, workoutGrid } from '../../utils/progressCalcs';
import ColumnChart from './ColumnChart';
import Legend from './Legend';
import LineChart from './LineChart';
import ScoreRing from './ScoreRing';
import { dayLabel, shortDate, timeOf } from './format';

const signed = (n) => `${n > 0 ? '+' : ''}${n}%`;
const kcal = (n) => Math.round(n).toLocaleString('en-GB');
const tonnes = (kg) => (kg / 1000).toFixed(1);

function monthText(hits) {
  const m = monthlyConsistencyChange(hits);
  if (!m) return 'A month-over-month change appears once you have two months of history.';
  return `${Math.round(m.currentPct)}% this month, ${Math.round(m.prevPct)}% last month.`;
}

function RingButton({ ring, on, onPick }) {
  const trend = ring.trend == null ? null : Math.round(ring.trend);
  let sub = ring.sub;
  let subColor = 'text-text-muted';
  if (trend === 0) sub = 'no change';
  else if (trend != null) {
    sub = `${trend > 0 ? '↑' : '↓'} ${Math.abs(trend)}%`;
    subColor = trend > 0 ? 'text-success' : 'text-warning';
  }

  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      className={`flex flex-col items-center pt-2 pb-2.5 rounded-xl transition-colors ${on ? 'bg-forest' : ''}`}
    >
      <ScoreRing percent={ring.percent} text={ring.text} color={ring.color} />
      <span className={`text-xs font-medium mt-2 ${on ? 'text-text-strong' : 'text-text-muted'}`}>{ring.label}</span>
      <span className={`text-[11.5px] font-semibold mt-0.5 min-h-[1.5em] ${on && subColor === 'text-text-muted' ? 'text-text' : subColor}`}>{sub}</span>
    </button>
  );
}

function Stat({ value, of, label }) {
  return (
    <div>
      <div className="font-serif text-[25px] leading-none text-accent">
        {value}{of != null && <span className="text-[13px] text-text-muted"> of {of}</span>}
      </div>
      <div className="text-xs text-text-muted mt-1.5">{label}</div>
    </div>
  );
}

const DAY_STYLES = {
  done: 'bg-accent border-accent',
  missed: 'border-danger',
  pending: 'border-border-strong',
  rest: 'bg-border border-border',
};
const DAY_WORDS = { done: 'done', missed: 'missed', pending: 'still to do', rest: 'rest' };

// Without a schedule there is nothing to miss, so days are only done or not.
function WorkoutDetail({ hits, scheduled }) {
  const grid = workoutGrid(scheduled ? hits : hits.map((d) => ({ ...d, counts: d.hit })), hits.at(-1).date);
  const pending = grid.days.some((d) => d.state === 'pending');

  return (
    <>
      <div className="flex gap-7 mb-4">
        {scheduled ? (
          <>
            <Stat value={grid.streak} label={`session${grid.streak === 1 ? '' : 's'} in a row`} />
            <Stat value={grid.done} of={grid.planned} label="planned sessions done" />
          </>
        ) : (
          <Stat value={grid.done} label={`workout${grid.done === 1 ? '' : 's'} in 30 days`} />
        )}
      </div>
      <div className="grid grid-cols-10 gap-[5px]" role="list" aria-label="Last 30 days">
        {grid.days.map((d) => (
          <div
            key={d.date} role="listitem" aria-label={`${dayLabel(d.date)}: ${DAY_WORDS[d.state]}`}
            className={`aspect-square rounded-[5px] border-[1.5px] ${DAY_STYLES[d.state]}`}
          />
        ))}
      </div>
      <Legend
        items={[
          { label: 'Done', color: PALETTE.sage },
          ...(scheduled ? [{ label: 'Missed', color: PALETTE.danger, outline: true }] : []),
          ...(pending ? [{ label: 'To do', color: 'var(--satis-border-strong)', outline: true }] : []),
          { label: 'Rest', color: PALETTE.border },
        ]}
      />
    </>
  );
}

function ProteinDetail({ series }) {
  if (series.length < 2) return <p className="text-xs text-text-muted">Not enough data yet — log more to see a trend.</p>;
  const first = series[0].date;
  const last = series.at(-1).date;
  return (
    <LineChart
      points={series.map((p) => ({ t: timeOf(p.date), value: p.value }))}
      color={METRIC_COLORS.protein}
      domain={[timeOf(first), timeOf(last)]}
      range={[0, 100]}
      formatAxis={(v) => `${v}%`}
      labels={[{ t: timeOf(first), text: shortDate(first), anchor: 'start' }, { t: timeOf(last), text: dayLabel(last), anchor: 'end' }]}
      said="Protein score over 30 days"
    />
  );
}

function CaloriesDetail({ caloriesOn, target }) {
  const min = target.min || 2000;
  const max = target.max || 2400;
  const colorOf = (v) => {
    if (v === 0) return PALETTE.border;
    if (v < min) return PALETTE.slate;
    return v <= max ? PALETTE.success : PALETTE.danger;
  };
  const days = Array.from({ length: 14 }, (_, i) => subDays(new Date(), 14 - i));
  const bars = days.map((d) => ({ key: format(d, 'yyyy-MM-dd'), value: caloriesOn(d) }));

  return (
    <>
      <ColumnChart
        bars={bars.map((b) => ({ ...b, color: colorOf(b.value) }))}
        from={shortDate(days[0])}
        to="Yesterday"
        said={`Daily calories for 14 days: ${bars.map((b) => (b.value ? kcal(b.value) : 'none logged')).join(', ')}`}
      />
      <Legend
        items={[
          { label: 'In range', color: PALETTE.success },
          { label: 'Under', color: PALETTE.slate },
          { label: 'Over', color: PALETTE.danger },
        ]}
      />
    </>
  );
}

function VolumeDetail({ weeks }) {
  return (
    <ColumnChart
      bars={weeks.map((w, i) => ({
        key: w.weekStart, value: w.volume, color: i >= weeks.length - 4 ? METRIC_COLORS.volume : 'var(--satis-border-strong)',
      }))}
      from={shortDate(weeks[0].weekStart)}
      to="This week"
      said={`Weight lifted each week for 8 weeks, in tonnes: ${weeks.map((w) => tonnes(w.volume)).join(', ')}`}
    />
  );
}

// Four rings that double as tabs: the picked one opens its detail in the same card.
export default function Drivers({ workoutHits, scheduled, proteinHits, proteinMin, calorieHits, calorieLabel, calorieRule, calorieTarget, caloriesOn, volume }) {
  const [picked, setPicked] = useState('workouts');
  const workouts = rollingConsistency(workoutHits);
  const protein = rollingConsistency(proteinHits);
  const calories = rollingConsistency(calorieHits);
  const change = volume.previous > 0 ? Math.round(((volume.current - volume.previous) / volume.previous) * 100) : null;

  const score = ({ score: value, trend }) => ({ percent: Math.round(value), text: `${Math.round(value)}%`, trend });
  const rings = [
    { id: 'workouts', label: 'Workouts', color: 'sage', ...score(workouts) },
    { id: 'protein', label: 'Protein', color: 'clay', ...score(protein) },
    { id: 'calories', label: calorieLabel, color: 'honey', ...score(calories) },
    { id: 'volume', label: 'Volume', color: 'sage', text: change == null ? '--' : signed(change), sub: change == null ? null : 'vs 30 days' },
  ];

  const detail = {
    workouts: {
      title: 'Workouts', span: '30 days', note: monthText(workoutHits),
      body: <WorkoutDetail hits={workoutHits} scheduled={scheduled} />,
    },
    protein: {
      title: 'Protein', span: '7-day score, 30 days',
      note: `Days you reached at least ${proteinMin} g. ${monthText(proteinHits)}`,
      body: <ProteinDetail series={protein.series} />,
    },
    calories: {
      title: 'Calories', span: '14 days', note: `The score counts days ${calorieRule}. ${monthText(calorieHits)}`,
      body: <CaloriesDetail caloriesOn={caloriesOn} target={calorieTarget} />,
    },
    volume: {
      title: 'Volume lifted', span: '8 weeks',
      note: `${tonnes(volume.current)} tonnes in the last 30 days, against ${tonnes(volume.previous)} in the 30 before.`,
      body: <VolumeDetail weeks={volume.weeks} />,
    },
  }[picked];

  return (
    <Card className="px-2.5!">
      <div className="grid grid-cols-4 gap-1">
        {rings.map((r) => <RingButton key={r.id} ring={r} on={r.id === picked} onPick={() => setPicked(r.id)} />)}
      </div>
      <div className="mx-1.5 mt-3.5 pt-4 border-t border-border">
        <div className="flex items-baseline justify-between gap-2.5 mb-3.5">
          <span className="text-sm font-medium text-text-strong">{detail.title}</span>
          <span className="text-xs text-text-muted">{detail.span}</span>
        </div>
        {detail.body}
        <p className="text-[13px] leading-normal mt-3.5">{detail.note}</p>
      </div>
    </Card>
  );
}
