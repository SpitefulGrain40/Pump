import { useRef, useState } from 'react';
import { addDays, differenceInCalendarWeeks, eachDayOfInterval, format, isToday, max, min, parseISO, startOfWeek } from 'date-fns';
import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useWorkoutSchedule, useWorkoutTemplates } from '../hooks/useWorkoutLogs';
import { useUserProfile } from '../hooks/useUserProfile';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { getActivity, readDay } from '../utils/activities';
import { sessionTemplate, withDayExercises } from '../utils/dayExercises';
import { getPhaseLabel, resolveDaySchedule } from '../utils/schedule';
import { startLabel } from '../utils/workoutSession';
import { showToast } from '../utils/toast';
import WorkoutLogger from './WorkoutLogger';
import DayDetails from './schedule/DayDetails';
import DayEditor from './schedule/DayEditor';
import DayStrip from './schedule/DayStrip';
import PlanningBanner from './schedule/PlanningBanner';
import BottomSheet from './ui/BottomSheet';
import Card from './ui/Card';
import DayTile from './ui/DayTile';
import ScreenHeader from './ui/ScreenHeader';

const MONDAY = { weekStartsOn: 1 };
const toDateStr = (date) => format(date, 'yyyy-MM-dd');
const range = (start, days) => eachDayOfInterval({ start, end: addDays(start, days - 1) }).map(toDateStr);

const RELATIVE_WEEKS = { '-1': 'Last week', 0: 'This week', 1: 'Next week' };

function ArrowButton({ icon: Icon, label, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="w-11 h-11 shrink-0 flex items-center justify-center bg-surface border border-border rounded-xl text-text-muted">
      <Icon size={18} />
    </button>
  );
}

function ViewSwitch({ view, onChange }) {
  return (
    <div className="shrink-0 flex p-0.5 bg-surface border border-border rounded-full" role="group" aria-label="View">
      {[['fortnight', 'Fortnight'], ['day', 'Day']].map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-pressed={view === id}
          // The invisible edge above and below keeps a 44px tap area
          className={`relative h-8 px-3 rounded-full text-xs font-semibold transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 ${view === id ? 'bg-accent-dim text-text-strong' : 'text-text-muted'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function PhaseLabel({ phase }) {
  if (!phase) return null;
  return (
    <span className="flex items-center gap-1.5 font-sans text-xs text-text-muted">
      {phase.dot && <span className={`w-1.5 h-1.5 rounded-full ${phase.dot}`} />}{phase.label}
    </span>
  );
}

export default function Schedule({ onNavigate, onOpenCoach }) {
  const { schedule, setDay } = useWorkoutSchedule();
  const { getTemplate, setTemplate } = useWorkoutTemplates();
  const { profile, getWeekTypeForDate } = useUserProfile();
  const [completedDays, setCompletedDays] = useLocalStorage('pump-completed-workouts', {});

  const [view, setView] = useLocalStorage('pump-schedule-view', 'fortnight');
  const [startDate, setStartDate] = useState(() => startOfWeek(new Date(), MONDAY));
  const [selected, setSelected] = useState(() => toDateStr(new Date()));
  const [sheet, setSheet] = useState(null); // { dateStr, editing }
  const [activeWorkout, setActiveWorkout] = useState(null);
  const touchStart = useRef(null);

  const pattern = profile.schedulePattern;
  // Cycles shorter than a fortnight (such as 4 on, 4 off) change phase by the day, not the week
  const byDay = !!pattern?.cycleStart && pattern.labels?.length > 0 && pattern.cycleLength > 0 && pattern.cycleLength < 14;
  const showWeekType = pattern?.type === 'alternating' || pattern?.type === 'custom';

  const dayFor = (dateStr) => readDay(resolveDaySchedule(profile, schedule, dateStr));

  const phaseFor = (dateStr) => {
    if (byDay) {
      const label = getPhaseLabel(pattern, dateStr);
      const on = label === pattern.labels[0];
      return { label, shift: on ? 'day' : 'off', dot: on ? 'bg-accent' : 'bg-off' };
    }
    return showWeekType ? { label: getWeekTypeForDate(parseISO(dateStr)) } : null;
  };

  const tileFor = (dateStr) => {
    const date = parseISO(dateStr);
    const day = dayFor(dateStr);
    const status = completedDays[dateStr] ?? {};
    const sessions = ['lunch', 'evening'].filter((key) => day[key]);
    const main = getActivity((day.lunch ?? day.evening)?.type);
    const phase = phaseFor(dateStr);
    return {
      day: format(date, 'EEE'),
      date: format(date, 'd'),
      activity: sessions.map((key) => getActivity(day[key].type).label).join(' and ') || 'Nothing planned',
      tint: main.tint,
      today: isToday(date),
      done: sessions.length > 0 && sessions.every((key) => status[key]),
      shift: phase?.shift,
      shiftLabel: phase?.label,
      icon: (
        <>
          {main.emoji}
          {sessions.length > 1 && (
            <span className="flex justify-center gap-1 mt-1">
              {sessions.map((key) => <span key={key} className={`w-1 h-1 rounded-full ${status[key] ? 'bg-success' : 'bg-text'}`} />)}
            </span>
          )}
        </>
      ),
    };
  };

  const weekTitle = (monday) => {
    const relative = RELATIVE_WEEKS[differenceInCalendarWeeks(monday, new Date(), MONDAY)] ?? `Week of ${format(monday, 'd MMM')}`;
    if (!showWeekType) return relative;
    const type = getWeekTypeForDate(monday);
    return `${type.length === 1 ? `Week ${type}` : type} · ${relative}`;
  };

  const toggleComplete = (dateStr, session) => {
    setCompletedDays((prev) => ({ ...prev, [dateStr]: { ...prev[dateStr], [session]: !prev[dateStr]?.[session] } }));
  };

  const clearDay = (dateStr) => {
    const before = schedule[dateStr];
    setDay(dateStr, null);
    setSheet(null);
    showToast('Day cleared', { onUndo: () => setDay(dateStr, before) });
  };

  // "Every time" changes the list shared by all sessions of that type. Any one-off
  // list on this day goes, or it would hide the change.
  const saveExercises = (dateStr, sessionType, exercises, everyTime) => {
    const day = dayFor(dateStr);
    if (everyTime) setTemplate(day[sessionType].type, exercises);
    if (!everyTime || day[sessionType].exercises) setDay(dateStr, withDayExercises(day, sessionType, everyTime ? null : exercises));
    showToast(everyTime ? `Saved for every ${getActivity(day[sessionType].type).label} session` : 'Saved for this day');
  };

  const startWorkout = (dateStr, sessionType) => {
    const session = dayFor(dateStr)[sessionType];
    setActiveWorkout({
      name: `${getActivity(session.type).label} · ${format(parseISO(dateStr), 'd MMM')}`,
      date: dateStr,
      sessionType,
      exercises: sessionTemplate(session, getTemplate).exercises,
    });
    setSheet(null);
  };

  const details = (dateStr) => (
    <DayDetails
      key={dateStr}
      day={dayFor(dateStr)}
      completed={completedDays[dateStr]}
      getTemplate={getTemplate}
      getStartText={(session) => startLabel(dateStr, session)}
      onToggle={(session) => toggleComplete(dateStr, session)}
      onStart={(session) => startWorkout(dateStr, session)}
      onEdit={() => setSheet({ dateStr, editing: true })}
      onSaveExercises={(...change) => saveExercises(dateStr, ...change)}
      onClear={schedule[dateStr] != null ? () => clearDay(dateStr) : undefined}
    />
  );

  const step = (days) => setSelected((current) => toDateStr(addDays(parseISO(current), days)));
  const onTouchEnd = (e) => {
    const { clientX, clientY } = e.changedTouches[0];
    const dx = clientX - touchStart.current.x;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(clientY - touchStart.current.y)) step(dx < 0 ? 1 : -1);
  };

  const weeks = [startDate, addDays(startDate, 7)];
  // Two weeks back to four ahead, stretched to reach the chosen day
  const thisWeek = startOfWeek(new Date(), MONDAY);
  const stripDays = eachDayOfInterval({
    start: min([addDays(thisWeek, -14), parseISO(selected)]),
    end: max([addDays(thisWeek, 34), parseISO(selected)]),
  }).map(toDateStr);
  const shown = view === 'day' ? [selected] : range(startDate, 14);
  const legend = [...new Map(
    shown.flatMap((dateStr) => ['lunch', 'evening'].map((key) => dayFor(dateStr)[key]?.type))
      .filter(Boolean).map(getActivity).filter((a) => a.emoji).map((a) => [a.label, a]),
  ).values()];

  const owner = profile.name ? `${profile.name.split(' ')[0]}'s` : 'Your';
  const sheetDate = sheet && parseISO(sheet.dateStr);

  return (
    <div className="px-5 pt-4 pb-20 space-y-4">
      <ScreenHeader title="Schedule" subtitle={[`${owner} plan`, pattern?.description].filter(Boolean).join(' · ')} action={<ViewSwitch view={view} onChange={setView} />} />

      <PlanningBanner
        profile={profile}
        schedule={schedule}
        getWeekType={getWeekTypeForDate}
        onAskCoach={() => (onOpenCoach ? onOpenCoach() : onNavigate('coach'))}
      />

      {view === 'fortnight' ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <ArrowButton icon={CaretLeftIcon} label="Back a week" onClick={() => setStartDate((d) => addDays(d, -7))} />
            <span className="text-[13.5px] font-semibold text-text-strong">
              {format(startDate, 'd MMM')} – {format(addDays(startDate, 13), 'd MMM yyyy')}
            </span>
            <ArrowButton icon={CaretRightIcon} label="Forward a week" onClick={() => setStartDate((d) => addDays(d, 7))} />
          </div>
          {weeks.map((monday) => (
            <section key={toDateStr(monday)}>
              <h2 className="satis-eyebrow font-sans mb-2">{weekTitle(monday)}</h2>
              <div className="satis-week">
                {range(monday, 7).map((dateStr) => (
                  <DayTile key={dateStr} {...tileFor(dateStr)} onClick={() => setSheet({ dateStr })} />
                ))}
              </div>
            </section>
          ))}
        </>
      ) : (
        <>
          <DayStrip days={stripDays.map((dateStr) => ({ dateStr, tile: tileFor(dateStr) }))} selected={selected} onSelect={setSelected} />
          <section
            onTouchStart={(e) => { touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
            onTouchEnd={onTouchEnd}
          >
            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 min-w-0">
                <h2 className="text-lg leading-tight mb-0.5">
                  {isToday(parseISO(selected)) ? 'Today' : format(parseISO(selected), 'EEEE')} · {format(parseISO(selected), 'd MMM')}
                </h2>
                <PhaseLabel phase={phaseFor(selected)} />
              </div>
              <ArrowButton icon={CaretLeftIcon} label="Previous day" onClick={() => step(-1)} />
              <ArrowButton icon={CaretRightIcon} label="Next day" onClick={() => step(1)} />
            </div>
            {details(selected)}
          </section>
        </>
      )}

      {(byDay || legend.length > 0) && (
        <Card>
          {byDay && (
            <div className={legend.length > 0 ? 'pb-3.5 mb-3.5 border-b border-border' : ''}>
              <div className="satis-eyebrow mb-2.5">Shift rota</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {pattern.labels.map((label, i) => (
                  <span key={label} className="flex items-center gap-1.5 text-xs">
                    <span className={`w-1.5 h-1.5 rounded-full ${i === 0 ? 'bg-accent' : 'bg-off'}`} />{label}
                  </span>
                ))}
              </div>
            </div>
          )}
          {!byDay && <div className="satis-eyebrow mb-2.5">Activities</div>}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {legend.map(({ label, emoji }) => (
              <span key={label} className="flex items-center gap-1.5 text-xs text-text-muted"><span aria-hidden>{emoji}</span>{label}</span>
            ))}
          </div>
        </Card>
      )}

      <BottomSheet
        open={!!sheet}
        title={sheet && (
          <>
            {isToday(sheetDate) && 'Today · '}{format(sheetDate, 'EEEE d MMM')}
            <PhaseLabel phase={phaseFor(sheet.dateStr)} />
          </>
        )}
        onClose={() => setSheet(null)}
      >
        {sheet?.editing ? (
          <DayEditor
            day={dayFor(sheet.dateStr)}
            defaultCalories={profile.calorieTarget?.max || 2300}
            onSave={(day) => { setDay(sheet.dateStr, day); setSheet(null); }}
            onCancel={() => setSheet(view === 'day' ? null : { dateStr: sheet.dateStr })}
          />
        ) : sheet && details(sheet.dateStr)}
      </BottomSheet>

      {activeWorkout && <WorkoutLogger workout={activeWorkout} onClose={() => setActiveWorkout(null)} onOpenCoach={onOpenCoach} />}
    </div>
  );
}
