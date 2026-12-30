import { useState, useEffect, useRef } from 'react';
import { XIcon, CheckIcon, TrophyIcon, PlayIcon, PauseIcon, ArrowCounterClockwiseIcon, ChatCircleIcon, SkipForwardIcon, ArrowRightIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useWorkoutLogs } from '../hooks/useWorkoutLogs';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { formatWorkoutPrompt, markSessionComplete, findReplaceableLog, applyPendingInputs, addSet, removeSet, restoreSet } from '../utils/workoutSession';
import { hideToast, showToast } from '../utils/toast';
import CoachOverlay, { CoachButton } from './CoachOverlay';
import Button from './ui/Button';
import { useCoversPage } from './ui/usePop';
import { format } from 'date-fns';

// Set number, last time, reps, weight, tick
const SET_GRID = 'grid gap-1.5 px-1 grid-cols-[28px_minmax(76px,1fr)_minmax(56px,76px)_minmax(56px,76px)_44px]';

function parseWeight(weightStr) {
  if (typeof weightStr === 'number') return weightStr;
  if (!weightStr || weightStr === '-') return 0;
  const match = String(weightStr).match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

export default function WorkoutLogger({ workout, onClose, onOpenCoach }) {
  const { logs, logWorkout, completeWorkout, getExerciseHistory } = useWorkoutLogs();
  const [, setCompletedDays] = useLocalStorage('pump-completed-workouts', {});
  const sessionType = workout.sessionType || 'lunch';
  const [exercises, setExercises] = useState([]);
  const [inputValues, setInputValues] = useState({}); // raw string values during editing: key = `${exIdx}-${setIdx}-${field}`
  const [currentExercise, setCurrentExercise] = useState(0);
  const [timer, setTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [restTime] = useState(90);
  const [newPRs, setNewPRs] = useState([]);
  const [isComplete, setIsComplete] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [editingSets, setEditingSets] = useState(false);
  const undoToast = useRef(null);

  // Undoing a removed set makes no sense once the workout has closed
  useEffect(() => () => hideToast(undoToast.current), []);

  useEffect(() => {
    if (workout?.exercises) {
      const workoutDate = workout.date || format(new Date(), 'yyyy-MM-dd');

      // Restore draft if one exists for this date
      try {
        const saved = localStorage.getItem('pump-workout-draft');
        if (saved) {
          const draft = JSON.parse(saved);
          // Drafts saved before sessions were recorded have no sessionType.
          const sameSession = !draft.sessionType || draft.sessionType === sessionType;
          if (draft.date === workoutDate && sameSession && Array.isArray(draft.exercises)) {
            setExercises(draft.exercises);
            return;
          }
        }
      } catch { /* ignore malformed draft */ }

      const exerciseData = workout.exercises.map((ex) => {
        const history = getExerciseHistory(ex.name, 1);
        const prev = history[0] || null;
        const plannedWeight = typeof ex.weight === 'number' ? ex.weight : parseWeight(ex.weight);

        // Reps can be words, such as "30 sec": the box starts at the number
        const reps = parseWeight(ex.reps);

        // Parse previous weight - could be number or string from old data
        const rawPrevWeight = prev?.weight?.[0];
        const prevWeight = typeof rawPrevWeight === 'number' ? rawPrevWeight : parseWeight(rawPrevWeight);
        const prevReps = typeof prev?.reps?.[0] === 'number' ? prev.reps[0] : reps;

        const initialWeight = prevWeight > 0 ? prevWeight : plannedWeight;

        return {
          name: ex.name,
          notes: ex.notes || '',
          skipped: false,
          planned: { sets: ex.sets, reps: ex.reps, weight: plannedWeight },
          prev: prev ? {
            reps: prevReps,
            weight: prevWeight
          } : null,
          actual: {
            sets: Array(ex.sets).fill(false),
            reps: Array(ex.sets).fill(reps),
            weight: Array(ex.sets).fill(initialWeight),
          },
        };
      });
      setExercises(exerciseData);
    }
  }, [workout]);

  useEffect(() => {
    let interval;
    if (isTimerRunning && timer > 0) {
      interval = setInterval(() => {
        setTimer((t) => {
          if (t <= 1) {
            setIsTimerRunning(false);
            if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timer]);

  const saveDraft = (updated) => {
    const workoutDate = workout.date || format(new Date(), 'yyyy-MM-dd');
    localStorage.setItem('pump-workout-draft', JSON.stringify({ date: workoutDate, sessionType, exercises: updated, savedAt: new Date().toISOString() }));
  };

  // Boxes still being typed in are keyed by set number, so commit them first
  const changeSets = (change) => {
    const updated = change(applyPendingInputs(exercises, inputValues));
    setInputValues({});
    setExercises(updated);
    saveDraft(updated);
  };

  const handleRemoveSet = (exerciseIndex, setIndex) => {
    const { actual } = applyPendingInputs(exercises, inputValues)[exerciseIndex];
    const removed = { sets: actual.sets[setIndex], reps: actual.reps[setIndex], weight: actual.weight[setIndex] };
    changeSets((current) => removeSet(current, exerciseIndex, setIndex));
    undoToast.current = showToast('Set removed', {
      onUndo: () => {
        setInputValues({});
        setExercises((current) => {
          const updated = restoreSet(current, exerciseIndex, setIndex, removed);
          saveDraft(updated);
          return updated;
        });
      },
    });
  };

  const handleSetComplete = (exerciseIndex, setIndex) => {
    const updated = [...exercises];
    updated[exerciseIndex].actual.sets[setIndex] = !updated[exerciseIndex].actual.sets[setIndex];
    setExercises(updated);

    if (updated[exerciseIndex].actual.sets[setIndex]) {
      setTimer(restTime);
      setIsTimerRunning(true);
    }

    // Auto-save progress to localStorage on every set tick
    saveDraft(updated);
  };

  const handleValueChange = (exerciseIndex, setIndex, field, value) => {
    const key = `${exerciseIndex}-${setIndex}-${field}`;
    setInputValues(prev => ({ ...prev, [key]: value }));
  };

  const handleValueBlur = (exerciseIndex, setIndex, field) => {
    const key = `${exerciseIndex}-${setIndex}-${field}`;
    const raw = inputValues[key];
    if (raw === undefined) return;
    const parsed = parseFloat(raw);
    const numeric = isNaN(parsed) ? 0 : parsed;
    const updated = [...exercises];
    updated[exerciseIndex].actual[field][setIndex] = numeric;
    setExercises(updated);
    setInputValues(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const getInputValue = (exerciseIndex, setIndex, field) => {
    const key = `${exerciseIndex}-${setIndex}-${field}`;
    return key in inputValues ? inputValues[key] : String(exercises[exerciseIndex]?.actual[field][setIndex] ?? '');
  };

  const handleFinishWorkout = () => {
    const workoutDate = workout.date || format(new Date(), 'yyyy-MM-dd');
    const finished = applyPendingInputs(exercises, inputValues);
    setExercises(finished);
    setInputValues({});

    const existingWorkout = findReplaceableLog(logs, workoutDate, sessionType)
      || logWorkout(workoutDate, finished, sessionType);

    // completeWorkout filters skipped + zero-set exercises before persisting
    // and before any PR calculation. This prevents the old "Infinity PR" bug
    // (Math.max of empty array → -Infinity, stored as null after JSON round-trip).
    const prs = completeWorkout(existingWorkout.id, finished);
    // Tick the session off on the schedule now, whatever the user does next.
    setCompletedDays((prev) => markSessionComplete(prev, workoutDate, sessionType));
    setNewPRs(prs);
    setIsComplete(true);
    hideToast(undoToast.current);
    localStorage.removeItem('pump-workout-draft');
  };

  // Hold-to-confirm for Finish — a fill bar sweeps the button over HOLD_MS;
  // releasing early cancels, so an accidental tap can't end the workout.
  const HOLD_MS = 1200;
  const [holdProgress, setHoldProgress] = useState(0);
  const holdRaf = useRef(null);
  const holdStartRef = useRef(0);

  const stopHold = () => {
    if (holdRaf.current) cancelAnimationFrame(holdRaf.current);
    holdRaf.current = null;
    setHoldProgress(0);
  };

  const startHold = () => {
    if (holdRaf.current) return;
    holdStartRef.current = performance.now();
    const tick = (now) => {
      const pct = Math.min(((now - holdStartRef.current) / HOLD_MS) * 100, 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        holdRaf.current = null;
        setHoldProgress(0);
        handleFinishWorkout();
        return;
      }
      holdRaf.current = requestAnimationFrame(tick);
    };
    holdRaf.current = requestAnimationFrame(tick);
  };

  useCoversPage();

  // Cancel any in-flight hold animation if the logger unmounts mid-press.
  useEffect(() => () => { if (holdRaf.current) cancelAnimationFrame(holdRaf.current); }, []);

  const handleSkipExercise = (index) => {
    const updated = [...exercises];
    updated[index] = { ...updated[index], skipped: !updated[index].skipped };
    setExercises(updated);
    // Persist skip state to draft
    saveDraft(updated);
    // Auto-advance past skipped exercise (unless it's the last one)
    if (updated[index].skipped && index < exercises.length - 1) {
      setCurrentExercise(index + 1);
    }
  };

  const handleAskCoach = () => {
    // Coach picks this up and pre-fills its input when it opens.
    localStorage.setItem('pump-pending-coach-prompt', formatWorkoutPrompt(workout.name, exercises, newPRs));
    onClose();
    onOpenCoach();
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (isComplete) {
    return (
      <div className="fixed inset-0 z-[70] bg-bg overflow-y-auto">
        <div className="satis-enter min-h-full max-w-md mx-auto px-6 py-8 flex flex-col items-center justify-center text-center">
          <div className="satis-complete w-20 h-20 mb-5 rounded-full bg-success/15 border-2 border-success text-success flex items-center justify-center">
            <CheckIcon size={36} />
          </div>
          <h2 className="text-[26px] text-success">Workout complete!</h2>
          <p className="text-sm text-text-muted mt-1 mb-6">{workout.name}</p>

          {newPRs.length > 0 && (
            <div className="w-full bg-warning/10 border border-warning/30 rounded-2xl px-5 py-4 mb-6">
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-warning mb-2">
                <TrophyIcon size={18} />New PRs!
              </div>
              {newPRs.map((pr) => <p key={pr.name} className="text-[13px] leading-relaxed">{pr.name}: {pr.weight} kg</p>)}
            </div>
          )}

          <p className="text-xs text-text-muted mb-4">Saved, and ticked off on your schedule.</p>
          {onOpenCoach && (
            <Button className="w-full mb-2.5" onClick={handleAskCoach}><ChatCircleIcon size={18} />Ask Coach for analysis</Button>
          )}
          <Button variant="secondary" className="w-full" onClick={onClose}>Done, no review</Button>
        </div>
      </div>
    );
  }

  const currentEx = exercises[currentExercise];
  const completedSets = currentEx?.actual.sets.filter(Boolean).length || 0;
  const totalSets = currentEx?.actual.sets.length || 0;
  const timerButton = 'w-11 h-11 rounded-full bg-accent/20 flex items-center justify-center';

  const numberBox = (setIndex, field, props) => (
    <input
      type="number"
      aria-label={`Set ${setIndex + 1} ${field === 'reps' ? 'reps' : 'weight in kg'}`}
      value={getInputValue(currentExercise, setIndex, field)}
      onChange={(e) => handleValueChange(currentExercise, setIndex, field, e.target.value)}
      onBlur={() => handleValueBlur(currentExercise, setIndex, field)}
      className="w-full h-11 px-1 bg-bg border border-border-strong rounded-[10px] text-center text-sm text-text-strong focus:outline-none focus:border-accent"
      {...props}
    />
  );

  return (
    <div className="fixed inset-0 bg-bg flex flex-col z-[70]">
      <header className="pl-5 pr-2 py-2.5 border-b border-border flex items-center justify-between">
        <div>
          <h2 className="font-sans text-[15px] font-semibold">{workout.name}</h2>
          <p className="text-xs text-text-muted mt-0.5">Exercise {currentExercise + 1} of {exercises.length}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close workout" className="w-11 h-11 flex items-center justify-center text-text-muted">
          <XIcon size={24} />
        </button>
      </header>

      {/* Rest timer */}
      {timer > 0 && (
        <div className="px-5 py-2 flex items-center justify-between bg-accent/10 border-b border-accent/15 text-accent">
          <span className="text-xs font-bold uppercase tracking-wider">Rest</span>
          <div className="flex items-center gap-2.5">
            <span className="font-serif text-[28px] leading-none tabular-nums">{formatTime(timer)}</span>
            <button type="button" onClick={() => setIsTimerRunning(!isTimerRunning)} aria-label={isTimerRunning ? 'Pause rest' : 'Resume rest'} className={timerButton}>
              {isTimerRunning ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <button type="button" onClick={() => { setTimer(restTime); setIsTimerRunning(true); }} aria-label="Restart rest" className={timerButton}>
              <ArrowCounterClockwiseIcon size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5">
        {currentEx?.skipped && (
          <div className="py-12 text-center">
            <SkipForwardIcon size={48} className="mx-auto mb-4 text-text-muted opacity-50" />
            <h3 className="text-[22px] text-text-muted line-through">{currentEx.name}</h3>
            <p className="text-text-muted text-sm mt-1.5 mb-4">Skipped — will not be logged</p>
            <Button variant="secondary" onClick={() => handleSkipExercise(currentExercise)}>Unskip</Button>
          </div>
        )}
        {currentEx && !currentEx.skipped && (
          <>
            <div className="text-center mb-5">
              <h3 className="text-[22px]">{currentEx.name}</h3>
              <p className="text-[13px] text-text-muted mt-1">
                Coach: {currentEx.planned.sets}×{currentEx.planned.reps}
                {currentEx.planned.weight > 0 && ` @ ${currentEx.planned.weight}kg`}
              </p>
              {currentEx.notes && <p className="text-xs text-text-muted mt-1">{currentEx.notes}</p>}
            </div>

            <div className={`${SET_GRID} pb-2 text-[10px] font-semibold uppercase tracking-wider text-text-dim text-center`}>
              <span />
              <span className="text-left pl-1">Prev</span>
              <span>Reps</span>
              <span>kg</span>
              <span />
            </div>

            <div className="space-y-1.5">
              {currentEx.actual.sets.map((completed, setIndex) => (
                <div key={setIndex} className={`${SET_GRID} items-center py-2 rounded-[11px] ${completed ? 'bg-success/15' : 'bg-surface'}`}>
                  <span className="w-7 h-7 rounded-full bg-border flex items-center justify-center text-[11px] font-bold">{setIndex + 1}</span>
                  <span className="pl-1 text-xs text-text-muted truncate">
                    {currentEx.prev ? `${currentEx.prev.reps}×${currentEx.prev.weight}kg` : '—'}
                  </span>
                  {numberBox(setIndex, 'reps', { inputMode: 'numeric' })}
                  {numberBox(setIndex, 'weight', { inputMode: 'decimal', step: '0.5' })}
                  {editingSets ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveSet(currentExercise, setIndex)}
                      disabled={totalSets === 1}
                      aria-label={`Remove set ${setIndex + 1}`}
                      className="w-11 h-11 rounded-full bg-danger/20 text-text-strong flex items-center justify-center disabled:opacity-40"
                    >
                      <TrashIcon size={18} />
                    </button>
                  ) : <button
                    type="button"
                    onClick={() => handleSetComplete(currentExercise, setIndex)}
                    aria-label={`Set ${setIndex + 1} done`}
                    aria-pressed={completed}
                    className={`w-11 h-11 rounded-full border-2 flex items-center justify-center transition-colors ${
                      completed ? 'bg-success border-success text-on-success' : 'border-border-strong'
                    }`}
                  >
                    {completed && <CheckIcon size={20} />}
                  </button>}
                </div>
              ))}
            </div>

            {editingSets && (
              <Button variant="secondary" className="w-full mt-2.5" onClick={() => changeSets((current) => addSet(current, currentExercise))}>
                <PlusIcon size={16} />Add set
              </Button>
            )}
            <div className="mt-2.5 flex items-center justify-center gap-1 text-[13px] text-text-muted">
              <span>{completedSets} / {totalSets} sets completed</span>
              <button type="button" onClick={() => setEditingSets((v) => !v)} aria-label={editingSets ? 'Finish changing sets' : 'Change sets'} className="h-11 px-2 flex items-center">
                <span className="px-3 py-1 rounded-full bg-surface border border-border text-xs font-semibold">{editingSets ? 'Done' : 'Edit'}</span>
              </button>
            </div>
          </>
        )}
      </div>

      <footer className="px-5 pt-3.5 pb-4 border-t border-border">
        <div className="flex gap-2.5">
          <Button variant="secondary" className="flex-1 py-2.5" onClick={() => setCurrentExercise(Math.max(0, currentExercise - 1))} disabled={currentExercise === 0}>
            Previous
          </Button>
          {currentExercise === exercises.length - 1 ? (
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              className="relative flex-[2] min-h-11 bg-success text-on-success rounded-xl text-[13.5px] font-bold overflow-hidden select-none touch-none"
            >
              <span
                className="absolute inset-y-0 left-0 bg-text-strong/35"
                style={{ width: `${holdProgress}%`, transition: holdProgress === 0 ? 'width 200ms ease-out' : 'none' }}
              />
              <span className="relative">{holdProgress > 0 ? 'Keep holding…' : 'Hold to finish'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentExercise(Math.min(exercises.length - 1, currentExercise + 1))}
              className={`flex-[2] min-h-11 flex items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-semibold transition-colors ${
                completedSets === totalSets ? 'bg-accent text-on-success' : 'bg-accent-dim text-text-strong'
              }`}
            >
              Next<ArrowRightIcon size={15} />
            </button>
          )}
        </div>
        {currentEx && !currentEx.skipped && (
          <button
            type="button"
            onClick={() => handleSkipExercise(currentExercise)}
            className="w-full min-h-11 -mb-2 text-text-muted text-xs flex items-center justify-center gap-1.5"
          >
            <SkipForwardIcon size={14} />Skip this exercise
          </button>
        )}
      </footer>

      {showCoach
        ? <CoachOverlay onClose={() => setShowCoach(false)} className="z-[80]" />
        : <CoachButton onClick={() => setShowCoach(true)} className="bottom-32 z-[75]" />}
    </div>
  );
}
