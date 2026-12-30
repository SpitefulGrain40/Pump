import { useLocalStorage, useLocalStorageArray } from './useLocalStorage';
import { createWorkoutLog, WORKOUT_TEMPLATES } from '../utils/dataSchemas';
import { format, parseISO, startOfWeek, addDays } from 'date-fns';

export function useWorkoutLogs() {
  const { items: logs, add, update, clear } = useLocalStorageArray('pump-workout-logs', []);
  const [prs, setPRs] = useLocalStorage('pump-prs', {});

  const logWorkout = (date, exercises, sessionType) => {
    const workout = createWorkoutLog(date, exercises, sessionType);
    add(workout);
    return workout;
  };

  const completeWorkout = (workoutId, exercises) => {
    const now = new Date().toISOString();
    const newPRs = [];

    // Drop skipped exercises and exercises with no completed sets entirely —
    // they don't belong in the log and must never produce PRs.
    const loggable = (exercises || []).filter((ex) => {
      if (ex?.skipped) return false;
      if (!ex?.actual || !Array.isArray(ex.actual.sets)) return false;
      const completedCount = ex.actual.sets.filter(Boolean).length;
      return completedCount > 0;
    });

    loggable.forEach((ex) => {
      // Only count weights from sets that were actually completed (checked).
      const completedWeights = ex.actual.sets
        .map((done, i) => (done ? Number(ex.actual.weight?.[i]) : null))
        .filter((w) => w !== null && Number.isFinite(w) && w > 0);

      if (completedWeights.length === 0) return; // safety: bodyweight exercise or all zero — no PR

      const maxWeight = Math.max(...completedWeights);
      if (!Number.isFinite(maxWeight) || maxWeight <= 0) return; // guard against Infinity

      const currentPR = prs[ex.name];
      const currentBest = Number(currentPR?.weight);
      if (!currentPR || !Number.isFinite(currentBest) || maxWeight > currentBest) {
        newPRs.push({ name: ex.name, weight: maxWeight, date: now });
        setPRs((prev) => ({
          ...prev,
          [ex.name]: { weight: maxWeight, date: now },
        }));
      }
    });

    update(workoutId, { completedAt: now, exercises: loggable });
    return newPRs;
  };

  const getTodaysWorkout = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    return logs.find((w) => w.date === today);
  };

  const getWorkoutForDate = (date) => {
    const dateStr = format(typeof date === 'string' ? parseISO(date) : date, 'yyyy-MM-dd');
    return logs.find((w) => w.date === dateStr);
  };

  const getCompletedWorkouts = (days = 30) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    return logs.filter((w) => w.completedAt && new Date(w.date) >= cutoff);
  };

  const getExerciseHistory = (exerciseName, limit = 10) => {
    const history = [];

    logs.forEach((workout) => {
      if (!workout.completedAt) return;

      const exercise = workout.exercises?.find((e) => e.name === exerciseName);
      if (exercise && exercise.actual) {
        history.push({
          date: workout.date,
          ...exercise.actual,
        });
      }
    });

    return history.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit);
  };

  // Filter out malformed PRs (Infinity/null from old buggy logs) before exposing.
  const isValidPR = (pr) => pr && Number.isFinite(Number(pr.weight)) && Number(pr.weight) > 0;
  const getPR = (exerciseName) => {
    const pr = prs[exerciseName];
    return isValidPR(pr) ? pr : null;
  };

  const getAllPRs = () => {
    const out = {};
    for (const [name, pr] of Object.entries(prs)) {
      if (isValidPR(pr)) out[name] = pr;
    }
    return out;
  };

  return {
    logs,
    prs,
    setPRs,
    logWorkout,
    completeWorkout,
    getTodaysWorkout,
    getWorkoutForDate,
    getCompletedWorkouts,
    getExerciseHistory,
    getPR,
    getAllPRs,
    clear,
  };
}

export function useWorkoutSchedule() {
  const [schedule, setSchedule] = useLocalStorage('pump-workout-schedule', {});

  const setWorkoutForDate = (date, workoutType) => {
    const dateStr = format(typeof date === 'string' ? parseISO(date) : date, 'yyyy-MM-dd');
    setSchedule((prev) => ({
      ...prev,
      [dateStr]: workoutType,
    }));
  };

  // Set one day, or clear it with null. Written straight away rather than on the
  // next render, because Undo can be tapped after this screen has gone.
  const setDay = (dateStr, day) => {
    const next = JSON.parse(localStorage.getItem('pump-workout-schedule') || '{}');
    if (day == null) delete next[dateStr];
    else next[dateStr] = day;
    localStorage.setItem('pump-workout-schedule', JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('local-storage-update', { detail: { key: 'pump-workout-schedule' } }));
    setSchedule(next);
  };

  const getWorkoutForDate = (date) => {
    const dateStr = format(typeof date === 'string' ? parseISO(date) : date, 'yyyy-MM-dd');
    return schedule[dateStr] || null;
  };

  const getWorkoutTemplate = (workoutType) => {
    return WORKOUT_TEMPLATES[workoutType] || null;
  };

  const getFortnightSchedule = (startDate = new Date()) => {
    const start = startOfWeek(startDate, { weekStartsOn: 1 });
    const days = [];

    for (let i = 0; i < 14; i++) {
      const date = addDays(start, i);
      const dateStr = format(date, 'yyyy-MM-dd');
      days.push({
        date: dateStr,
        dayOfWeek: format(date, 'EEE'),
        workoutType: schedule[dateStr] || null,
      });
    }

    return days;
  };

  const generateDefaultSchedule = (weekType, startDate) => {
    const weekAPattern = ['push', 'rest', 'pull', 'rest', 'legs', 'active', 'rest'];
    const weekBPattern = ['rest', 'push', 'rest', 'pull', 'rest', 'legs', 'active'];

    const patternA = weekType === 'A' ? weekAPattern : weekBPattern;
    const patternB = weekType === 'A' ? weekBPattern : weekAPattern;

    const start = startOfWeek(startDate || new Date(), { weekStartsOn: 1 });
    const newSchedule = { ...schedule };

    for (let i = 0; i < 7; i++) {
      const dateA = addDays(start, i);
      const dateB = addDays(start, i + 7);
      newSchedule[format(dateA, 'yyyy-MM-dd')] = patternA[i];
      newSchedule[format(dateB, 'yyyy-MM-dd')] = patternB[i];
    }

    setSchedule(newSchedule);
    return newSchedule;
  };

  return {
    schedule,
    setDay,
    setWorkoutForDate,
    getWorkoutForDate,
    getWorkoutTemplate,
    getFortnightSchedule,
    generateDefaultSchedule,
    setSchedule,
  };
}

export function useWorkoutTemplates() {
  const [templates, setTemplates] = useLocalStorage('pump-workout-templates', WORKOUT_TEMPLATES);

  const getTemplate = (type) => templates[type] || WORKOUT_TEMPLATES[type] || null;

  const addExercise = (templateName, exercise) => {
    setTemplates(prev => {
      const template = prev[templateName] || WORKOUT_TEMPLATES[templateName];
      if (!template) return prev;

      return {
        ...prev,
        [templateName]: {
          ...template,
          exercises: [...(template.exercises || []), exercise]
        }
      };
    });
  };

  const removeExercise = (templateName, exerciseName) => {
    setTemplates(prev => {
      const template = prev[templateName] || WORKOUT_TEMPLATES[templateName];
      if (!template) return prev;

      return {
        ...prev,
        [templateName]: {
          ...template,
          exercises: (template.exercises || []).filter(e => e.name !== exerciseName)
        }
      };
    });
  };

  const updateExercise = (templateName, exerciseName, updates) => {
    setTemplates(prev => {
      const template = prev[templateName] || WORKOUT_TEMPLATES[templateName];
      if (!template) return prev;

      return {
        ...prev,
        [templateName]: {
          ...template,
          exercises: (template.exercises || []).map(e =>
            e.name === exerciseName ? { ...e, ...updates } : e
          )
        }
      };
    });
  };

  const setTemplate = (templateName, exercises) => {
    setTemplates(prev => ({
      ...prev,
      [templateName]: {
        ...(prev[templateName] || WORKOUT_TEMPLATES[templateName] || {}),
        exercises,
      }
    }));
  };

  return {
    templates,
    getTemplate,
    addExercise,
    removeExercise,
    updateExercise,
    setTemplate,
    setTemplates,
  };
}
