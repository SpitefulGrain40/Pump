import { useState } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { BarbellIcon, CaretDownIcon, CheckIcon, PersonIcon, RulerIcon, ScalesIcon } from '@phosphor-icons/react';
import { getMetric } from '../utils/metrics';
import { getGoalProgress, getPace, INTENT_LABELS } from '../utils/goal';
import { recentChange } from '../utils/progressCalcs';
import { METRIC_COLORS, PALETTE, TARGET_COLOR } from '../utils/palette';
import { timeOf, timeSpan } from './progress/format';
import LogToday from './home/LogToday';
import Card from './ui/Card';
import ProgressBar from './ui/ProgressBar';

const ICONS = { weight: ScalesIcon, waist: RulerIcon, bodyfat: RulerIcon, leanmass: PersonIcon, strength: BarbellIcon };

const W = 320;
const H = 88;

function Trend({ series, target, color, label }) {
  const values = [...series.map((p) => p.value), ...(target != null ? [target] : [])];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const from = timeOf(series[0].date);
  const span = timeOf(series.at(-1).date) - from || 1;
  const x = (p) => 4 + ((timeOf(p.date) - from) / span) * (W - 12);
  const y = (v) => 8 + (1 - (v - low) / (high - low || 1)) * (H - 20);
  const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const last = series.at(-1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${label} trend`}>
      <path d={`${line} L${x(last)} ${H} L${x(series[0])} ${H} Z`} fill={color} opacity=".14" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {target != null && <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke={TARGET_COLOR} strokeWidth="1.5" strokeDasharray="4 4" />}
      <circle cx={x(last)} cy={y(last.value)} r="4.5" fill={color} stroke={PALETTE.surface} strokeWidth="2.5" />
    </svg>
  );
}

function Figure({ label, value, className = '', labelClass = 'text-text-muted' }) {
  return (
    <div className={className}>
      <div className={`text-[11px] mb-0.5 ${labelClass}`}>{label}</div>
      <div className="font-serif text-base">{value}</div>
    </div>
  );
}

function Change({ change, unit, good }) {
  const size = Math.abs(change.delta).toFixed(1);
  if (size === '0.0') return <span className="text-text-muted">Steady over {timeSpan(change.days)}</span>;
  return (
    <span className={good ? 'text-success' : 'text-warning'}>
      {change.delta > 0 ? 'Up' : 'Down'} {size}{unit} in {timeSpan(change.days)}
    </span>
  );
}

// Slim card for the main goal. Tap to open its trend and today's weigh-in.
export default function GoalCard({ profile, data }) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());

  const goal = profile.goal || { intent: 'maintain', primaryMetric: 'weight', targets: {} };
  const metric = getMetric(goal.primaryMetric);
  const Icon = ICONS[metric.key] ?? ScalesIcon;
  const unit = metric.unit === '%' ? '%' : ` ${metric.unit}`;
  const show = (v) => (v == null ? '—' : `${v}${unit}`);

  const current = metric.getCurrent(profile, data);
  const series = metric.getSeries(profile, data);
  const target = metric.supportsTarget ? goal.targets?.[goal.primaryMetric] : null;
  const targetValue = target?.value ?? null;
  const start = series[0]?.value ?? current;
  const percent = targetValue == null ? null : getGoalProgress({ start, current, target: targetValue }).percent;
  const pace = getPace({ series, target, percent, now });
  const change = recentChange(series);
  const good = change && (metric.goodDirection(goal.intent) === 'up' ? change.delta > 0 : change.delta < 0);
  const daysLeft = target?.date ? differenceInCalendarDays(parseISO(target.date), now) : null;

  return (
    <Card className="p-0!">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full p-4 flex items-center gap-3.5 text-left">
        <span className="w-[38px] h-[38px] shrink-0 rounded-[11px] bg-surface text-accent flex items-center justify-center"><Icon size={20} /></span>
        <span className="flex-1 min-w-0">
          <span className="block satis-eyebrow">{INTENT_LABELS[goal.intent]} · {metric.label}</span>
          <span className="flex items-baseline gap-1.5 mt-1">
            <span className="font-serif text-[21px] text-text-strong">{current ?? '—'}</span>
            <span className="text-xs text-text-muted">{metric.unit}</span>
          </span>
        </span>
        <span className="shrink-0 text-right text-xs">
          {pace && (
            <span className={`flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wide mb-1 ${pace.good ? 'text-text' : 'text-warning'}`}>
              {pace.good && <CheckIcon size={12} weight="bold" />}{pace.label}
            </span>
          )}
          {percent != null ? <span className="text-text-muted">{percent}% to goal</span> : change && <Change change={change} unit={unit} good={good} />}
        </span>
        <CaretDownIcon size={18} className={`shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          <div className="bg-surface border border-border rounded-[14px] p-4">
            {series.length > 0 ? (
              <>
                <Trend series={series} target={targetValue} color={METRIC_COLORS[metric.key] ?? PALETTE.sage} label={metric.label} />
                <div className="flex justify-between mt-3">
                  <Figure label="Start" value={show(start)} />
                  <Figure label="Now" value={show(current)} className="text-center text-text-strong" />
                  {targetValue != null && <Figure label="Target" value={show(targetValue)} className="text-right text-warning" labelClass="" />}
                </div>
              </>
            ) : (
              <p className="text-sm text-text-muted text-center py-4">No {metric.label.toLowerCase()} history yet — log some to see your trend.</p>
            )}
          </div>

          {percent != null && (
            <div>
              <ProgressBar label="Progress to goal" value={percent} target={100} />
              <div className="flex justify-between gap-3 mt-2.5 text-[12.5px] text-text-muted">
                <span><span className="font-semibold text-text">{percent}%</span> to goal</span>
                {daysLeft != null && (
                  <span>{daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left` : 'Target date passed'} · {format(parseISO(target.date), 'd MMM yyyy')}</span>
                )}
              </div>
            </div>
          )}
          {change && <p className="text-[12.5px]"><Change change={change} unit={unit} good={good} /></p>}
          <LogToday />
        </div>
      )}
    </Card>
  );
}
