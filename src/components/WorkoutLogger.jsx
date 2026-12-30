import { useState, useEffect, useRef } from 'react';
import { XIcon, CheckIcon, TrophyIcon, PlayIcon, PauseIcon, ArrowCounterClockwiseIcon, ChatCircleIcon, CaretDownIcon, SkipForwardIcon } from '@phosphor-icons/react';
import { useWorkoutLogs } from '../hooks/useWorkoutLogs';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { formatWorkoutPrompt, markSessionComplete, findReplaceableLog, applyPendingInputs } from '../utils/workoutSession';
import Coach from './Coach';
import { format } from 'date-fns';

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

        // Parse previous weight - could be number or string from old data
        const rawPrevWeight = prev?.weight?.[0];
        const prevWeight = typeof rawPrevWeight === 'number' ? rawPrevWeight : parseWeight(rawPrevWeight);
        const prevReps = typeof prev?.reps?.[0] === 'number' ? prev.reps[0] : ex.reps;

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
            reps: Array(ex.sets).fill(ex.reps),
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

  const handleSetComplete = (exerciseIndex, setIndex) => {
    const updated = [...exercises];
    updated[exerciseIndex].actual.sets[setIndex] = !updated[exerciseIndex].actual.sets[setIndex];
    setExercises(updated);

    if (updated[exerciseIndex].actual.sets[setIndex]) {
      setTimer(restTime);
      setIsTimerRunning(true);
    }

    // Auto-save progress to localStorage on every set tick
    const workoutDate = workout.date || format(new Date(), 'yyyy-MM-dd');
    const draft = { date: workoutDate, sessionType, exercises: updated, savedAt: new Date().toISOString() };
    localStorage.setItem('pump-workout-draft', JSON.stringify(draft));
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

  // Cancel any in-flight hold animation if the logger unmounts mid-press.
  useEffect(() => () => { if (holdRaf.current) cancelAnimationFrame(holdRaf.current); }, []);

  const handleSkipExercise = (index) => {
    const updated = [...exercises];
    updated[index] = { ...updated[index], skipped: !updated[index].skipped };
    setExercises(updated);
    // Persist skip state to draft
    const workoutDate = workout.date || format(new Date(), 'yyyy-MM-dd');
    const draft = { date: workoutDate, sessionType, exercises: updated, savedAt: new Date().toISOString() };
    localStorage.setItem('pump-workout-draft', JSON.stringify(draft));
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
      <div className="fixed inset-0 bg-bg flex items-center justify-center z-[70] p-4">
        <div className="bg-surface rounded-2xl w-full max-w-sm p-6 text-center">
          <div className="w-16 h-16 bg-success/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckIcon size={32} className="text-success" />
          </div>
          <h2 className="text-xl mb-2">Workout Complete!</h2>
          <p className="text-text-muted mb-4">{workout.name}</p>

          {newPRs.length > 0 && (
            <div className="bg-warning/20 rounded-lg p-4 mb-4">
              <div className="flex items-center justify-center gap-2 text-warning mb-2">
                <TrophyIcon size={20} />
                <span className="font-semibold">New PRs!</span>
              </div>
              {newPRs.map((pr, i) => (
                <p key={i} className="text-sm">
                  {pr.name}: {pr.weight} kg
                </p>
              ))}
            </div>
          )}

          <p className="text-xs text-text-muted mb-3">Saved, and ticked off on your schedule.</p>

          {onOpenCoach && (
            <button
              onClick={handleAskCoach}
              className="w-full bg-accent text-bg py-3 rounded-lg font-semibold flex items-center justify-center gap-2 mb-2"
            >
              <ChatCircleIcon size={18} />
              Ask Coach for Analysis
            </button>
          )}
          <button onClick={onClose} className="w-full bg-surface-light py-3 rounded-lg font-medium">
            Done, no review
          </button>
        </div>
      </div>
    );
  }

  const currentEx = exercises[currentExercise];
  const completedSets = currentEx?.actual.sets.filter(Boolean).length || 0;
  const totalSets = currentEx?.planned.sets || 0;

  return (
    <div className="fixed inset-0 bg-bg flex flex-col z-[70]">
      <div className="bg-bg p-4 flex items-center justify-between">
        <div>
          <h2>{workout.name}</h2>
          <p className="text-sm text-text-muted">
            Exercise {currentExercise + 1} of {exercises.length}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onClose} className="text-text-muted hover:text-text">
            <XIcon size={24} />
          </button>
        </div>
      </div>

      {/* Rest Timer */}
      {timer > 0 && (
        <div className="bg-info/20 p-4 flex items-center justify-between">
          <span className="text-info font-medium">Rest</span>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-serif text-info">{formatTime(timer)}</span>
            <button
              onClick={() => setIsTimerRunning(!isTimerRunning)}
              className="p-2 bg-info/30 rounded-full"
            >
              {isTimerRunning ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <button
              onClick={() => { setTimer(restTime); setIsTimerRunning(true); }}
              className="p-2 bg-info/30 rounded-full"
            >
              <ArrowCounterClockwiseIcon size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {currentEx && currentEx.skipped && (
          <div className="space-y-4 py-12 text-center">
            <SkipForwardIcon size={48} className="mx-auto text-text-muted opacity-50" />
            <div>
              <h3 className="text-xl text-text-muted line-through">{currentEx.name}</h3>
              <p className="text-text-muted text-sm mt-2">Skipped — will not be logged</p>
            </div>
            <button
              onClick={() => handleSkipExercise(currentExercise)}
              className="px-4 py-2 bg-surface-light rounded-lg text-sm"
            >
              Unskip
            </button>
          </div>
        )}
        {currentEx && !currentEx.skipped && (
          <div className="space-y-4">
            <div className="text-center mb-4">
              <h3 className="text-xl">{currentEx.name}</h3>
              <p className="text-text-muted text-sm">
                Coach: {currentEx.planned.sets}×{currentEx.planned.reps}
                {currentEx.planned.weight > 0 && ` @ ${currentEx.planned.weight}kg`}
              </p>
              {currentEx.notes && (
                <p className="text-text-muted text-xs mt-1">{currentEx.notes}</p>
              )}
            </div>

            {/* Column Headers */}
            <div className="grid grid-cols-[auto_1fr_1fr_1fr_auto] gap-2 px-1 text-xs text-text-muted">
              <div className="w-8"></div>
              <div className="text-center">Prev</div>
              <div className="text-center">Reps</div>
              <div className="text-center">Weight</div>
              <div className="w-10"></div>
            </div>

            {/* Sets */}
            <div className="space-y-2">
              {currentEx.actual.sets.map((completed, setIndex) => (
                <div
                  key={setIndex}
                  className={`grid grid-cols-[auto_1fr_1fr_1fr_auto] gap-2 items-center p-2 rounded-lg ${
                    completed ? 'bg-success/20' : 'bg-surface-light'
                  }`}
                >
                  {/* Set Number */}
                  <div className="w-8 h-8 rounded-full bg-border flex items-center justify-center text-sm font-medium">
                    {setIndex + 1}
                  </div>

                  {/* Previous */}
                  <div className="text-center text-sm text-text-muted">
                    {currentEx.prev ? (
                      <span>{currentEx.prev.reps}×{currentEx.prev.weight}kg</span>
                    ) : (
                      <span className="opacity-50">—</span>
                    )}
                  </div>

                  {/* Actual Reps */}
                  <input
                    type="number"
                    value={getInputValue(currentExercise, setIndex, 'reps')}
                    onChange={(e) => handleValueChange(currentExercise, setIndex, 'reps', e.target.value)}
                    onBlur={() => handleValueBlur(currentExercise, setIndex, 'reps')}
                    className="w-full bg-bg border border-border-strong rounded px-2 py-1.5 text-center text-sm"
                  />

                  {/* Actual Weight */}
                  <input
                    type="number"
                    step="0.5"
                    value={getInputValue(currentExercise, setIndex, 'weight')}
                    onChange={(e) => handleValueChange(currentExercise, setIndex, 'weight', e.target.value)}
                    onBlur={() => handleValueBlur(currentExercise, setIndex, 'weight')}
                    className="w-full bg-bg border border-border-strong rounded px-2 py-1.5 text-center text-sm"
                  />

                  {/* Complete Checkbox */}
                  <button
                    onClick={() => handleSetComplete(currentExercise, setIndex)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      completed ? 'bg-success text-on-success' : 'bg-border'
                    }`}
                  >
                    {completed ? <CheckIcon size={20} /> : null}
                  </button>
                </div>
              ))}
            </div>

            {/* Progress indicator */}
            <div className="text-center text-sm text-text-muted">
              {completedSets} / {totalSets} sets completed
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="bg-bg p-4 border-t border-border space-y-2">
        <div className="flex gap-3">
          <button
            onClick={() => setCurrentExercise(Math.max(0, currentExercise - 1))}
            disabled={currentExercise === 0}
            className="flex-1 py-3 bg-surface-light rounded-lg font-medium disabled:opacity-50"
          >
            Previous
          </button>

          {currentExercise === exercises.length - 1 ? (
            <button
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              className="relative flex-1 py-3 bg-accent text-bg rounded-lg font-semibold overflow-hidden select-none touch-none"
            >
              <span
                className="absolute inset-y-0 left-0 bg-bg/25"
                style={{ width: `${holdProgress}%`, transition: holdProgress === 0 ? 'width 200ms ease-out' : 'none' }}
              />
              <span className="relative">{holdProgress > 0 ? 'Keep holding…' : 'Hold to Finish'}</span>
            </button>
          ) : (
            <button
              onClick={() => setCurrentExercise(Math.min(exercises.length - 1, currentExercise + 1))}
              className="flex-1 py-3 bg-info text-bg rounded-lg font-medium"
            >
              Next
            </button>
          )}
        </div>
        {currentEx && !currentEx.skipped && (
          <button
            onClick={() => handleSkipExercise(currentExercise)}
            className="w-full py-2 text-text-muted text-xs hover:text-text flex items-center justify-center gap-2"
          >
            <SkipForwardIcon size={14} />
            Skip this exercise
          </button>
        )}
      </div>

      {/* Coach floating bubble — same as rest of app */}
      {!showCoach && (
        <button
          onClick={() => setShowCoach(true)}
          className="fixed bottom-20 right-4 z-[75] w-12 h-12 bg-accent rounded-full flex items-center justify-center shadow-lg"
          title="Ask Coach"
        >
          <ChatCircleIcon size={22} className="text-bg" />
        </button>
      )}

      {/* Coach modal — slides up over workout */}
      {showCoach && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-bg">
          <div className="flex items-center justify-between px-4 pt-3 pb-1 border-b border-border">
            <button
              onClick={() => setShowCoach(false)}
              className="p-2 text-text-muted hover:text-text rounded-lg"
            >
              <CaretDownIcon size={22} />
            </button>
            <span className="text-xs text-text-muted">Coach</span>
            <div className="w-10" />
          </div>
          <div className="flex-1 overflow-hidden">
            <Coach onClose={() => setShowCoach(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
