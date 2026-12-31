import { useState, useRef, useEffect, useCallback } from 'react';
import { differenceInDays, format, subDays, parseISO } from 'date-fns';
import { SparkleIcon, MagnifyingGlassIcon, XIcon, ImageIcon, GearIcon, CameraIcon } from '@phosphor-icons/react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useSettings } from '../hooks/useSettings';
import { useUserProfile } from '../hooks/useUserProfile';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { useWorkoutLogs, useWorkoutSchedule, useWorkoutTemplates } from '../hooks/useWorkoutLogs';
import { useWeightHistory } from '../hooks/useWeightHistory';
import { useMeasurementHistory } from '../hooks/useMeasurementHistory';
import { useCheckin, readCheckin } from '../hooks/useCheckin';
import ChatMessage from './coach/ChatMessage';
import BottomSheet from './ui/BottomSheet';
import Button from './ui/Button';
import ChatBubble from './ui/ChatBubble';
import ChatInput from './ui/ChatInput';
import ErrorNotice from './ui/ErrorNotice';
import Chip from './ui/Chip';
import Input from './ui/Input';
import { knownExercises, withKnownNames } from '../utils/exerciseGroups';
import { hideToast, showToast } from '../utils/toast';
import {
  CHECKIN_REQUEST, isCheckinActive, splitCommands, describeChanges,
  supersede, isProposalOpen, buildCheckinPrompt, mergeDayFigures,
} from '../utils/checkin';
import { readSettings as readGarminSettings, readCache as readGarminCache } from '../services/garmin';
import { explainError, needsKey } from '../utils/aiErrors';
import { summariseForCoach } from '../utils/energy';
import { DAYS_ANSWERS, endSetupChat, readSetupChat, saveSetupChat, savesSchedule } from '../utils/setupChat';
import {
  sendMessage,
  buildCoachSystemPrompt,
  buildContextFromState,
  buildPerformanceContext,
  parseAICommands,
  COACH_TOOLS,
  GARMIN_TOOL,
} from '../services/ai';
import {
  calculateBodyFatNavy,
  calculateTDEE,
  calculateGoalTargets,
  getBodyFatCategory,
} from '../utils/calculations';

// Fetch URL content via Jina AI Reader
async function fetchUrlContent(url) {
  const jinaUrl = `https://r.jina.ai/${url}`;
  const response = await fetch(jinaUrl, {
    headers: { 'Accept': 'text/markdown' }
  });
  if (!response.ok) throw new Error('Failed to fetch URL');
  const text = await response.text();
  // Limit content to avoid token explosion
  return text.slice(0, 8000);
}

// Extract URLs from text
function extractUrls(text) {
  const urlRegex = /https?:\/\/[^\s<>"']+/g;
  return text.match(urlRegex) || [];
}

// calorieTarget → "calorie target"
const fieldName = (key) => (key === 'tdee' ? 'TDEE' : key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`));

const createMessage = (role, content, extra) => ({ role, content, timestamp: Date.now(), ...extra });
const createProposal = (commands, lines) => ({ commands, lines, status: 'pending', createdAt: Date.now() });

const QUICK_PROMPTS = [
  { label: 'Progress + schedule review', prompt: "Review my last 2 weeks — completion, weight trend and nutrition averages. Then tell me honestly if I'm on track, and suggest any changes to my workout templates or training cycle to keep me progressing." },
  { label: 'Set up my cycle', prompt: "Help me set up my training cycle. I'll describe my routine (shift pattern, which workouts on which days) and you save it." },
  { label: 'Log meal', prompt: "I just ate. Let me describe it and you help me log the calories and protein." },
  { label: 'Today\'s workout', prompt: "What's my workout for today? Walk me through it." },
];

// The "Chat cleared" message. Its Undo stops being offered once the chat moves on.
let clearedToast = null;

export default function Coach() {
  // Chat history is held in plain React state (so attached images can render
  // for the current session) but persisted via persistMessages below, which
  // ALWAYS strips base64 images first. Using useLocalStorage here would
  // auto-persist the full image-bearing state and blow the 5MB quota.
  const [messages, setMessages] = useState(() => {
    try {
      const stored = localStorage.getItem('pump-chat-history');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  // A question handed over by another screen, ready to send
  const [pendingPrompt] = useState(() => localStorage.getItem('pump-pending-coach-prompt') || '');
  const [input, setInput] = useState(pendingPrompt);
  const [setupChat, setSetupChat] = useState(readSetupChat); // until Coach has saved a first schedule
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [pendingImage, setPendingImage] = useState(null);
  const [fetchingUrls, setFetchingUrls] = useState(false);
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [customSystemPrompt, setCustomSystemPrompt] = useLocalStorage('pump-coach-system-prompt', '');
  const [promptDraft, setPromptDraft] = useState('');
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  // Single source of truth for writing chat history: strip base64 images
  // (kept only in React state for in-session display) before persisting, so
  // storage never accumulates multi-MB images. Always writes to localStorage —
  // even if the component unmounted mid-request — but only setState if mounted.
  const persistMessages = useCallback((msgs) => {
    try {
      const stripped = msgs.map((m) => {
        if (!m.image) return m;
        const { image, ...rest } = m;
        return { ...rest, hadImage: true };
      });
      localStorage.setItem('pump-chat-history', JSON.stringify(stripped));
    } catch (e) {
      console.error('Failed to persist chat history:', e);
    }
    if (isMountedRef.current) setMessages(msgs);
  }, []);

  const { aiSettings, isConfigured } = useSettings();
  const { profile, updateProfile } = useUserProfile();
  const { meals, logMeal } = useNutritionLogs();
  const { logs: workoutLogs, prs, setPRs } = useWorkoutLogs();
  const { schedule, setWorkoutForDate, setSchedule } = useWorkoutSchedule();
  const { templates, addExercise, removeExercise, updateExercise, setTemplate } = useWorkoutTemplates();
  const { logWeight, entries: weightHistory } = useWeightHistory();
  const { logMeasurement, entries: measurementHistory } = useMeasurementHistory();
  const [completedDays, setCompletedDays] = useLocalStorage('pump-completed-workouts', {});
  const [memories, setMemories] = useLocalStorage('pump-coach-memories', []);

  const checkin = useCheckin();

  useEffect(() => {
    localStorage.removeItem('pump-pending-coach-prompt');
    hideToast(clearedToast);
  }, []);

  useEffect(() => {
    // Don't yank the view to the bottom while the user is browsing search hits.
    if (isSearching && searchQuery) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, error, isSearching, searchQuery]);

  // When a search is active, jump to the top of the results so the user can
  // scroll down through every match in order.
  useEffect(() => {
    if (isSearching && searchQuery) {
      messagesContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isSearching, searchQuery]);

  const executeCommands = (commands) => {
    const executed = [];
    const matchNames = (exercises) => withKnownNames(exercises, knownExercises(workoutLogs, templates));

    commands.forEach((cmd) => {
      try {
        if (cmd.type === 'LOG_MEAL' && cmd.data.items && cmd.data.totals) {
          const filteredItems = cmd.data.items.filter(item =>
            !item.name.toLowerCase().includes('total')
          );
          // Support backdating up to 2 days
          let mealDate = null;
          if (cmd.data.date) {
            const d = new Date(cmd.data.date);
            const daysDiff = differenceInDays(new Date(), d);
            if (daysDiff >= 0 && daysDiff <= 2) mealDate = cmd.data.date;
          }
          logMeal(filteredItems, cmd.data.totals, false, mealDate);
          const dateLabel = mealDate ? ` (${mealDate})` : '';
          executed.push(`✓ Logged meal${dateLabel}: ${cmd.data.totals.calories} kcal, ${cmd.data.totals.protein}g protein`);
        } else if (cmd.type === 'LOG_WEIGHT' && cmd.data.weight) {
          logWeight(cmd.data.weight);
          // Keep the profile's "current" snapshot in sync too, matching
          // the Home weigh-in — history is the source of truth Coach itself reads
          // from, but other surfaces (Settings, useUserProfile helpers) still
          // read profile.currentWeight directly.
          updateProfile({ currentWeight: cmd.data.weight });
          executed.push(`✓ Logged weight: ${cmd.data.weight} kg`);
        } else if (cmd.type === 'LOG_MEASUREMENT' && cmd.data && (cmd.data.waist != null || cmd.data.neck != null || cmd.data.hip != null || cmd.data.bodyFatManual != null)) {
          logMeasurement({
            waist: cmd.data.waist ?? null,
            neck: cmd.data.neck ?? null,
            hip: cmd.data.hip ?? null,
            bodyFatManual: cmd.data.bodyFatManual ?? null,
          });
          // Same profile-sync as the Home measurements form — only touch fields that
          // were actually provided.
          const profileUpdates = {};
          if (cmd.data.waist != null) profileUpdates.waistCircumference = cmd.data.waist;
          if (cmd.data.neck != null) profileUpdates.neckCircumference = cmd.data.neck;
          if (cmd.data.hip != null) profileUpdates.hipCircumference = cmd.data.hip;
          if (cmd.data.bodyFatManual != null) profileUpdates.bodyFatManual = cmd.data.bodyFatManual;
          if (Object.keys(profileUpdates).length) updateProfile(profileUpdates);
          const parts = [];
          if (cmd.data.waist != null) parts.push(`waist ${cmd.data.waist}cm`);
          if (cmd.data.neck != null) parts.push(`neck ${cmd.data.neck}cm`);
          if (cmd.data.hip != null) parts.push(`hip ${cmd.data.hip}cm`);
          if (cmd.data.bodyFatManual != null) parts.push(`body fat ${cmd.data.bodyFatManual}%`);
          executed.push(`✓ Logged measurements: ${parts.join(', ')}`);
        } else if (cmd.type === 'LOG_WORKOUT' && cmd.data.date && cmd.data.exercises) {
          // Log the workout with exercise details
          const workoutDate = cmd.data.date;
          const exercises = matchNames(cmd.data.exercises).map(ex => ({
            name: ex.name,
            group: ex.group,
            actual: {
              sets: ex.reps.map(() => true),
              reps: ex.reps,
              weight: ex.weight
            }
          }));

          // Create workout log entry
          const workoutLog = {
            id: `workout-${workoutDate}-${Date.now()}`,
            date: workoutDate,
            exercises,
            completedAt: new Date().toISOString(),
            notes: cmd.data.notes || ''
          };

          // Add to workout logs
          const existingLogs = JSON.parse(localStorage.getItem('pump-workout-logs') || '[]');
          existingLogs.push(workoutLog);
          localStorage.setItem('pump-workout-logs', JSON.stringify(existingLogs));

          // Check for PRs
          const newPRs = [];
          exercises.forEach(ex => {
            if (ex.actual.weight && ex.actual.weight.length > 0) {
              const maxWeight = Math.max(...ex.actual.weight.filter(w => w > 0));
              const currentPR = prs[ex.name];
              if (!currentPR || maxWeight > currentPR.weight) {
                newPRs.push({ name: ex.name, weight: maxWeight });
                setPRs(prev => ({
                  ...prev,
                  [ex.name]: { weight: maxWeight, date: new Date().toISOString() }
                }));
              }
            }
          });

          // Mark the day as complete (lunch session by default)
          setCompletedDays(prev => ({
            ...prev,
            [workoutDate]: { ...prev[workoutDate], lunch: true }
          }));

          let msg = `✓ Logged workout: ${exercises.length} exercises on ${workoutDate}`;
          if (newPRs.length > 0) {
            msg += `\n🏆 New PRs: ${newPRs.map(p => `${p.name} @ ${p.weight}kg`).join(', ')}`;
          }
          executed.push(msg);
        } else if (cmd.type === 'UPDATE_SCHEDULE' && cmd.data.date && cmd.data.workoutType) {
          setWorkoutForDate(cmd.data.date, cmd.data.workoutType);
          executed.push(`✓ Updated schedule: ${cmd.data.date} → ${cmd.data.workoutType}`);
        } else if (cmd.type === 'SET_SCHEDULE' && cmd.data) {
          // Bulk schedule update - merge with existing
          const dates = Object.keys(cmd.data);
          setSchedule(prev => ({ ...prev, ...cmd.data }));
          executed.push(`✓ Schedule updated: ${dates.length} days set`);
        } else if (cmd.type === 'SET_CYCLE_START' && cmd.data?.date) {
          updateProfile({ schedulePattern: { ...profile.schedulePattern, cycleStart: cmd.data.date } });
          executed.push(`✓ Cycle start moved to ${cmd.data.date}`);
        } else if (cmd.type === 'SET_CYCLE_TEMPLATE' && cmd.data) {
          // Atomic write of the whole position-based cycle (no merge — replaces it)
          updateProfile({ cycleTemplate: cmd.data });
          executed.push(`✓ Training cycle set: ${Object.keys(cmd.data).length} days`);
        } else if (cmd.type === 'UPDATE_PROFILE' && cmd.data) {
          const updates = { ...cmd.data };

          // If startingWeight not set but currentWeight is being set, set both
          if (updates.currentWeight && !profile.startingWeight) {
            updates.startingWeight = updates.currentWeight;
          }

          updateProfile(updates);

          // After profile update, calculate derived values (but respect user-provided values)
          const updatedProfile = { ...profile, ...updates };
          const calculations = cmd.factsOnly ? {} : calculateDerivedValues(updatedProfile, cmd.data);

          if (Object.keys(calculations).length > 0) {
            updateProfile(calculations);
            Object.entries(calculations).forEach(([key, value]) => {
              if (key === 'bodyFatPercentage' && value) {
                const category = getBodyFatCategory(updatedProfile.gender, value);
                executed.push(`✓ Body fat calculated: ${value}% (${category})`);
              } else if (key === 'tdee' && value) {
                executed.push(`✓ TDEE calculated: ${value} kcal/day`);
              } else if (key === 'calorieTarget' && value.min) {
                executed.push(`✓ Calorie target set: ${value.min}-${value.max} kcal/day`);
              } else if (key === 'proteinTarget' && value.min) {
                executed.push(`✓ Protein target set: ${value.min}-${value.max}g/day`);
              }
            });
          }

          // Show what was updated
          const updatedFields = Object.keys(cmd.data).filter(k => k !== 'onboardingComplete');
          if (updatedFields.length > 0) {
            executed.push(`✓ Profile updated: ${updatedFields.map(fieldName).join(', ')}`);
          }
          if (cmd.data.onboardingComplete) {
            executed.push(`✓ Onboarding complete! Welcome to Satis! 🎉`);
          }
        } else if (cmd.type === 'SAVE_MEMORY' && cmd.data.content) {
          const memory = {
            id: `memory-${Date.now()}`,
            type: cmd.data.type || 'other',
            content: cmd.data.content,
            date: cmd.data.date || null,
            createdAt: new Date().toISOString()
          };
          setMemories(prev => [...prev, memory]);
          executed.push(`✓ Remembered: ${cmd.data.content.substring(0, 50)}${cmd.data.content.length > 50 ? '...' : ''}`);
        } else if (cmd.type === 'FORGET_MEMORY' && cmd.data.content) {
          const searchTerm = cmd.data.content.toLowerCase();
          setMemories(prev => {
            const filtered = prev.filter(m => !m.content.toLowerCase().includes(searchTerm));
            if (filtered.length < prev.length) {
              executed.push(`✓ Forgot memory about: ${cmd.data.content}`);
            }
            return filtered;
          });
        } else if (cmd.type === 'UPDATE_TEMPLATE' && cmd.data) {
          const { action, template, exercise, updates } = cmd.data;
          if (action === 'add' && template && exercise) {
            const [added] = matchNames([exercise]);
            addExercise(template, added);
            executed.push(`✓ Added "${added.name}" to ${template} template`);
          } else if (action === 'remove' && template && cmd.data.exerciseName) {
            removeExercise(template, cmd.data.exerciseName);
            executed.push(`✓ Removed "${cmd.data.exerciseName}" from ${template} template`);
          } else if (action === 'update' && template && cmd.data.exerciseName && updates) {
            updateExercise(template, cmd.data.exerciseName, updates);
            executed.push(`✓ Updated "${cmd.data.exerciseName}" in ${template} template`);
          }
          } else if (cmd.type === 'SET_TEMPLATE' && cmd.data) {
            const { template, exercises } = cmd.data;
            if (template && Array.isArray(exercises)) {
              setTemplate(template, matchNames(exercises));
              executed.push(`✓ Set ${template} template: ${exercises.length} exercises`);
            }
          }
        } catch (e) {
        console.error('Command execution failed:', e);
      }
    });

    return executed;
  };

  const calculateDerivedValues = (p, userProvidedFields = {}) => {
    const calculations = {};

    // Calculate body fat if we have all measurements (unless user provided it)
    if (!userProvidedFields.bodyFatPercentage && p.gender && p.height && p.waistCircumference && p.neckCircumference) {
      const needsHip = p.gender === 'female';
      if (!needsHip || p.hipCircumference) {
        const bodyFat = calculateBodyFatNavy(
          p.gender,
          p.height,
          p.waistCircumference,
          p.neckCircumference,
          p.hipCircumference
        );
        if (bodyFat && bodyFat > 0 && bodyFat < 60) {
          calculations.bodyFatPercentage = bodyFat;
        }
      }
    }

    // Determine TDEE to use for calorie calculations
    // Priority: 1) user just provided it, 2) already in profile, 3) calculate
    let tdeeToUse = userProvidedFields.tdee || p.tdee;

    // Only calculate TDEE if user didn't provide it AND profile doesn't have it
    if (!tdeeToUse && p.gender && p.currentWeight && p.height && p.age) {
      const calculatedTdee = calculateTDEE(p.gender, p.currentWeight, p.height, p.age, p.activityLevel || 'moderate');
      if (calculatedTdee) {
        calculations.tdee = calculatedTdee;
        tdeeToUse = calculatedTdee;
      }
    }

    // Only auto-calculate calorie targets if user didn't provide them AND no targets exist yet
    // If user wants to change targets, they should tell Coach the new values directly
    if (!userProvidedFields.calorieTarget && !p.calorieTarget?.min && tdeeToUse) {
      const { calorieTarget } = calculateGoalTargets({ intent: p.goal?.intent || 'maintain', tdee: tdeeToUse, weight: p.currentWeight });
      if (calorieTarget.min) {
        calculations.calorieTarget = calorieTarget;
      }
    }

    // Only auto-calculate protein targets if user didn't provide them AND no targets exist yet
    if (!userProvidedFields.proteinTarget && !p.proteinTarget?.min && p.currentWeight) {
      const { proteinTarget } = calculateGoalTargets({ intent: p.goal?.intent || 'maintain', tdee: tdeeToUse, weight: p.currentWeight });
      if (proteinTarget.min) {
        calculations.proteinTarget = proteinTarget;
      }
    }

    return calculations;
  };

  const handleSend = async (messageText = input, { image = pendingImage, history = messages } = {}) => {
    if ((!messageText.trim() && !image) || isLoading) return;

    if (!isConfigured()) {
      setError({ ...needsKey('Coach needs an API key before it can reply.'), unsent: messageText });
      return;
    }
    setError(null);

    let finalMessageText = messageText.trim() || 'What is in this photo?';

    // Check for URLs and fetch their content
    const urls = extractUrls(finalMessageText);
    let urlContents = [];

    if (urls.length > 0) {
      setFetchingUrls(true);
      for (const url of urls.slice(0, 3)) { // Limit to 3 URLs
        try {
          const content = await fetchUrlContent(url);
          urlContents.push(`\n\n---\n**Content from ${url}:**\n${content}\n---`);
        } catch {
          urlContents.push(`\n\n(Couldn't open ${url})`);
        }
      }
      setFetchingUrls(false);
      if (urlContents.length > 0) {
        finalMessageText += urlContents.join('');
      }
    }

    const userMessage = createMessage('user', finalMessageText, { image: image || undefined });
    const updatedMessages = [...history, userMessage];
    hideToast(clearedToast);
    persistMessages(updatedMessages);
    setInput('');
    setPendingImage(null);
    setIsLoading(true);

    try {
      const context = buildContextFromState(profile, meals, workoutLogs, schedule, weightHistory, completedDays, templates, measurementHistory);
      // Read at send time: a check-in may have started a moment ago.
      const inCheckin = isCheckinActive(readCheckin());
      if (inCheckin) checkin.touch();
      const garminShared = !!(readGarminSettings().apiKey && readGarminSettings().shareWithCoach);
      const basePrompt = customSystemPrompt
        ? customSystemPrompt
        : buildCoachSystemPrompt(profile, context, context.performance, memories);
      const systemPrompt = inCheckin ? basePrompt + buildCheckinPrompt({ garminShared }) : basePrompt;

      // A check-in runs over several turns, so keep more of it.
      const chatMessages = updatedMessages.slice(inCheckin || setupChat ? -20 : -10).map((m) => ({
        role: m.role,
        content: m.proposal
          ? `${m.content}\n\n(Proposed changes, ${m.proposal.status === 'pending' && !isProposalOpen(m.proposal) ? 'expired' : m.proposal.status}: ${m.proposal.lines.join('; ')})`
          : m.content,
        image: m.image,
        timestamp: m.timestamp,
      }));

      // Insert a day-boundary marker when messages span multiple days
      const today = format(new Date(), 'yyyy-MM-dd');
      const messagesWithBoundaries = setupChat ? [{ role: 'user', content: setupChat.notes }] : [];
      let lastDate = null;
      for (const m of chatMessages) {
        if (!m.content && !m.image) continue;
        const msgDate = m.timestamp ? format(new Date(m.timestamp), 'yyyy-MM-dd') : today;
        if (lastDate && msgDate !== lastDate) {
          messagesWithBoundaries.push({
            role: 'user',
            content: `[System note: It is now ${format(new Date(), 'EEEE, MMMM d')}. The previous messages are from an earlier date. Today's nutrition and workout data has been refreshed in your system prompt.]`,
          });
        }
        const { timestamp, ...apiMessage } = m;
        messagesWithBoundaries.push(apiMessage);
        lastDate = msgDate;
      }

      // Build a tool executor that reads from localStorage hooks on demand.
      // Only wired for Anthropic — CLI and OpenRouter providers ignore it.
      const toolExecutor = async (name, input) => {
        const today = new Date();
        const cap = (n, max) => Math.min(n || 0, max);
        const cutoff = (days, max) => subDays(today, cap(days, max) || max);

        switch (name) {
          case 'get_garmin_summary': {
            const garmin = readGarminSettings();
            if (!garmin.apiKey || !garmin.shareWithCoach) return { error: 'Garmin sharing is switched off' };
            const span = cap(Number(input.days) || 7, 28);
            return summariseForCoach(readGarminCache(), span, format(today, 'yyyy-MM-dd'));
          }
          case 'get_nutrition_history': {
            const since = cutoff(input.days || 14, 90);
            const byDay = {};
            meals
              .filter(m => parseISO(m.timestamp) >= since)
              .forEach(m => {
                const day = format(parseISO(m.timestamp), 'yyyy-MM-dd');
                if (!byDay[day]) byDay[day] = { calories: 0, protein: 0 };
                byDay[day].calories += m.totals?.calories || 0;
                byDay[day].protein += m.totals?.protein || 0;
              });
            return byDay;
          }
          case 'get_meal_items': {
            const targetDate = input.date;
            return meals
              .filter(m => format(parseISO(m.timestamp), 'yyyy-MM-dd') === targetDate)
              .flatMap(m => m.items || [])
              .map(i => ({ name: i.name, calories: i.calories ?? 0, protein: i.protein ?? 0 }));
          }
          case 'get_workout_history': {
            const since = cutoff(input.days || 30, 180);
            let logs = workoutLogs
              .filter(w => w.completedAt && parseISO(w.date) >= since)
              .sort((a, b) => new Date(b.date) - new Date(a.date));
            if (input.exercise) {
              const q = input.exercise.toLowerCase();
              logs = logs.filter(w => w.exercises?.some(e => e.name?.toLowerCase().includes(q)));
            }
            return logs;
          }
          case 'get_pr_records': {
            if (input.exercise) {
              const q = input.exercise.toLowerCase();
              const entry = Object.entries(prs).find(([k]) => k.toLowerCase().includes(q));
              return entry ? Object.fromEntries([entry]) : {};
            }
            return prs;
          }
          case 'get_weight_history': {
            const since = cutoff(input.days || 30, 365);
            return weightHistory
              .filter(w => parseISO(w.date) >= since)
              .sort((a, b) => new Date(b.date) - new Date(a.date));
          }
          case 'get_workout_templates':
            return templates || {};
          case 'get_performance_summary': {
            // Resolve current weight from the history log itself, matching
            // buildContextFromState — don't trust profile.currentWeight alone.
            const latestW = weightHistory.length
              ? [...weightHistory].sort((a, b) => new Date(b.date) - new Date(a.date))[0]
              : null;
            return buildPerformanceContext(completedDays, weightHistory, meals, schedule, profile, latestW?.weight ?? profile.currentWeight);
          }
          case 'lookup_nutrition': {
            const { resolveNutrition } = await import('../utils/nutritionResolver');
            const r = await resolveNutrition({ query: input.query, barcode: input.barcode });
            return r
              ? { found: true, verified: r.verified, provenance: r.provenance, food: r.food }
              : { found: false };
          }
          default:
            return { error: `Unknown tool: ${name}` };
        }
      };

      const response = await sendMessage(aiSettings, messagesWithBoundaries, systemPrompt, {
        tools: readGarminSettings().apiKey && readGarminSettings().shareWithCoach
          ? [...COACH_TOOLS, GARMIN_TOOL]
          : COACH_TOOLS,
        toolExecutor,
      });
      if (!response.content) throw new Error('Empty reply');
      const { commands, cleanContent, incomplete } = parseAICommands(response.content);
      console.log('Parsed commands:', commands);
      // During a check-in, changes wait for the user's approval.
      const { run, held, dropped, finished } = splitCommands(commands, inCheckin);
      const executedActions = executeCommands(run);
      console.log('Executed actions:', executedActions);

      let assistantContent = cleanContent || (held.length > 0 ? 'Here is what I suggest.' : '');
      if (dropped.length > 0) assistantContent += `\n\nNot included: ${dropped.join(', ')}.`;
      if (incomplete) assistantContent += "\n\nSome of this wasn't saved. Ask me to try again.";
      if (setupChat && savesSchedule(run)) {
        endSetupChat();
        if (isMountedRef.current) setSetupChat(null);
      }
      if (executedActions.length > 0) {
        assistantContent += '\n\n' + executedActions.join('\n');
      }

      const assistantMessage = createMessage('assistant', assistantContent);

      if (held.length > 0) {
        assistantMessage.proposal = createProposal(held, describeChanges(held, profile));
      } else if (finished) {
        checkin.complete();
      }
      const history = held.length > 0 ? supersede(updatedMessages) : updatedMessages;
      const finalMessages = [...history, assistantMessage];
      // persistMessages strips images before writing and guards the mount check.
      persistMessages(finalMessages);
    } catch (err) {
      if (isMountedRef.current) {
        console.error('Coach request failed:', err);
        setError({ ...explainError(err, "Coach couldn't reply just now. Please try again."), unsent: messageText });
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  // The message is already in the chat, so send it again in place of itself
  const retry = () => {
    const unanswered = messages.at(-1)?.role === 'user' ? messages.at(-1) : null;
    handleSend(error.unsent, { image: unanswered?.image, history: unanswered ? messages.slice(0, -1) : messages });
  };

  // Put the message back in the box when Coach next opens
  const keepUnsent = () => {
    if (error.action === 'add-key' && error.unsent) localStorage.setItem('pump-pending-coach-prompt', error.unsent);
  };

  const startCheckinNow = () => {
    if (isLoading) return;
    // Don't open a check-in (which holds changes) if nothing can answer it.
    if (isConfigured()) checkin.start();
    handleSend(CHECKIN_REQUEST);
  };

  const answerProposal = (message, apply) => {
    if (!isProposalOpen(message.proposal)) return;
    const status = apply ? 'applied' : 'dismissed';
    const updated = messages.map((m) => (m === message ? { ...m, proposal: { ...m.proposal, status } } : m));
    if (apply) {
      const commands = message.proposal.commands
        .map((c) => mergeDayFigures(c, { profile, schedule }))
        .filter(Boolean);
      const done = executeCommands(commands);
      updated.push(createMessage('assistant', done.join('\n') || 'Nothing needed changing.'));
      checkin.reviewed();
    }
    persistMessages(updated);
  };

  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same photo can be picked again
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => setPendingImage(reader.result);
    reader.readAsDataURL(file);
  };

  const clearChat = () => {
    persistMessages([]);
    setError(null);
    endSetupChat();
    setSetupChat(null);
    clearedToast = showToast('Chat cleared', {
      onUndo: () => {
        persistMessages(messages);
        if (setupChat) saveSetupChat(setupChat);
        if (isMountedRef.current) setSetupChat(setupChat);
      },
    });
  };

  const toggleSearch = () => {
    setIsSearching(!isSearching);
    setSearchQuery('');
  };

  const filteredMessages = searchQuery
    ? messages.filter(m =>
        m.content.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

  // Coach's first question, not answered yet
  const asking = !!setupChat && !!messages.at(-1)?.opening && !isLoading && !isSearching;

  const headerButton = 'w-11 h-11 shrink-0 flex items-center justify-center';
  const photoButton = 'w-11 h-11 shrink-0 rounded-[13px] bg-surface border border-border text-text-muted flex items-center justify-center disabled:opacity-50';

  return (
    <div className="flex flex-col h-full bg-bg">
      <header className="px-5 py-3.5 border-b border-border">
        <div className="flex items-center">
          <span className="w-[38px] h-[38px] shrink-0 mr-3 rounded-[11px] bg-accent-dim text-accent flex items-center justify-center"><SparkleIcon size={20} /></span>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg leading-tight">Coach</h1>
            <p className="text-[11.5px] text-text-muted">Training &amp; nutrition</p>
          </div>
          <button
            type="button"
            onClick={clearChat}
            disabled={messages.length === 0 || isLoading}
            aria-label="Clear chat"
            className="h-11 px-2 text-[13px] font-semibold text-text-muted disabled:opacity-40"
          >
            Clear
          </button>
          <button type="button" onClick={() => { setPromptDraft(customSystemPrompt); setShowPromptEditor(true); }} aria-label="Edit Coach's personality" className={`${headerButton} text-text-muted`}>
            <GearIcon size={18} />
          </button>
          <button type="button" onClick={toggleSearch} aria-label="Search chat" aria-expanded={isSearching} className={`${headerButton} -mr-3 ${isSearching ? 'text-accent' : 'text-text-muted'}`}>
            <MagnifyingGlassIcon size={20} weight={isSearching ? 'bold' : 'regular'} />
          </button>
        </div>
        {isSearching && (
          <div className="mt-3">
            <Input type="search" aria-label="Search chat" placeholder="Search chat history…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} autoFocus />
            {searchQuery && (
              <p role="status" className="mt-2 text-xs text-text-muted">{filteredMessages.length} message{filteredMessages.length !== 1 ? 's' : ''} found</p>
            )}
          </div>
        )}
      </header>

      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {messages.length === 0 && !isLoading && (
          <div className="my-auto text-center font-serif">
            <h2 className="mb-2 text-[19px]">Hey {profile.name?.split(' ')[0] || 'there'} 👋</h2>
            <p className="max-w-60 mx-auto text-sm leading-relaxed text-text-muted">I can plan your schedule, adjust your meals and log anything for you.</p>
          </div>
        )}

        {filteredMessages.map((msg, i) => (
          <ChatMessage key={i} message={msg} disabled={isLoading} onAnswerProposal={(apply) => answerProposal(msg, apply)} />
        ))}

        {asking && (
          <div className="flex flex-wrap gap-2">
            {DAYS_ANSWERS.map(({ label, answer }) => <Chip key={label} className="min-h-11" onClick={() => handleSend(answer)}>{label}</Chip>)}
          </div>
        )}

        {fetchingUrls && <ChatBubble state="typing">Reading your link…</ChatBubble>}
        {isLoading && !fetchingUrls && <ChatBubble state="typing">Coach is typing…</ChatBubble>}

        <ErrorNotice error={error} onRetry={retry} onOpenSettings={keepUnsent} />

        <div ref={messagesEndRef} />
      </div>

      {checkin.active && (
        <div className="shrink-0 pl-5 pr-2 flex items-center justify-between gap-3 bg-accent-dim text-[13px] text-text">
          <span>Goal check-in: changes wait for your OK.</span>
          <button type="button" onClick={checkin.complete} className="min-h-11 px-3 shrink-0 font-semibold text-text-strong">Finish</button>
        </div>
      )}

      {!isLoading && !setupChat && (
        <div className="shrink-0 px-4 py-2 flex gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <Chip variant="prompt" className="min-h-11 shrink-0" onClick={startCheckinNow}>Goal check-in</Chip>
          {QUICK_PROMPTS.map(({ label, prompt }) => (
            <Chip key={label} variant="prompt" className="min-h-11 shrink-0" onClick={() => handleSend(prompt)}>{label}</Chip>
          ))}
        </div>
      )}

      <div className="px-4 py-3 border-t border-border">
        {pendingImage && (
          <div className="relative inline-block mb-3">
            <img src={pendingImage} alt="To send" className="max-h-32 rounded-lg" />
            <button type="button" onClick={() => setPendingImage(null)} aria-label="Remove photo" className="absolute -top-3 -right-5 w-11 h-11 flex items-center justify-center">
              <span className="w-7 h-7 rounded-full bg-surface-light border border-border-strong text-text flex items-center justify-center"><XIcon size={14} /></span>
            </button>
          </div>
        )}
        {/* Two inputs, so the camera hint stays on its own button */}
        <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageSelect} className="hidden" />
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
        <ChatInput
          value={input}
          onChange={setInput}
          onSend={() => handleSend()}
          placeholder={pendingImage ? 'Add a message…' : 'Ask Coach…'}
          disabled={isLoading}
          canSend={!!input.trim() || !!pendingImage}
          autoFocus={!!pendingPrompt}
          before={(
            <>
              <button type="button" onClick={() => cameraInputRef.current.click()} disabled={isLoading} aria-label="Take a photo" className={photoButton}><CameraIcon size={20} /></button>
              <button type="button" onClick={() => fileInputRef.current.click()} disabled={isLoading} aria-label="Choose from gallery" className={photoButton}><ImageIcon size={20} /></button>
            </>
          )}
        />
      </div>

      {showPromptEditor && (
        <BottomSheet
          title="Coach's personality"
          onClose={() => setShowPromptEditor(false)}
          closeOnOutsideTap={false}
          footer={(
            <div className="flex gap-2.5">
              <Button variant="secondary" className="flex-1" onClick={() => setPromptDraft('')}>Reset to default</Button>
              <Button className="flex-1" onClick={() => { setCustomSystemPrompt(promptDraft); setShowPromptEditor(false); }}>Save</Button>
            </div>
          )}
        >
          <p className="mb-3 text-[13px] text-text-muted">
            Replaces the instructions Coach normally gets, which include your profile and goals. Leave empty to use those. Takes effect from your next message.
          </p>
          <textarea
            value={promptDraft}
            onChange={(e) => setPromptDraft(e.target.value)}
            aria-label="Coach's instructions"
            placeholder="Leave empty to use the normal instructions…"
            className="w-full h-[38dvh] bg-surface border border-border-strong rounded-xl p-3 text-sm text-text-strong placeholder:text-text-dim resize-none focus:outline-none focus:border-accent"
          />
        </BottomSheet>
      )}
    </div>
  );
}
