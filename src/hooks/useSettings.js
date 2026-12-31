import { useLocalStorage } from './useLocalStorage';
import { upgradeModelId } from '../utils/models';
import { disableReminders } from '../services/reminders';
import { DEFAULT_AI_SETTINGS } from '../utils/dataSchemas';
import { clearSetupDraft } from '../utils/setupDraft';
import { useEffect } from 'react';

export function useSettings() {
  const [aiSettings, setAISettings] = useLocalStorage('pump-ai-settings', DEFAULT_AI_SETTINGS);

  // Migrate old model IDs on load
  useEffect(() => {
    const model = aiSettings.model && upgradeModelId(aiSettings.model);
    const anthropicModel = upgradeModelId(aiSettings.anthropicModel);
    if (model !== aiSettings.model || anthropicModel !== aiSettings.anthropicModel) {
      setAISettings((prev) => ({ ...prev, model, anthropicModel }));
    }
  }, []);

  const updateAISettings = (updates) => {
    setAISettings((prev) => ({ ...prev, ...updates }));
  };

  const getActiveApiKey = () => {
    return aiSettings.provider === 'openrouter' ? aiSettings.openrouterKey : aiSettings.anthropicKey;
  };

  const getActiveModel = () => {
    return aiSettings.provider === 'openrouter' ? aiSettings.model : aiSettings.anthropicModel;
  };

  const isConfigured = () => {
    if (aiSettings.provider === 'cli') return true;
    return getActiveApiKey()?.length > 0;
  };

  return {
    aiSettings,
    setAISettings,
    updateAISettings,
    getActiveApiKey,
    getActiveModel,
    isConfigured,
  };
}

// Strip base64 image data from a serialised chat-history string so backups
// stay small. A single un-stripped image can be several MB and push the whole
// backup past the localStorage quota on restore. Mirrors Coach.jsx's persist
// strip: drop `image`, mark `hadImage: true`.
function stripChatImages(chatHistoryStr) {
  if (!chatHistoryStr) return chatHistoryStr;
  try {
    const messages = JSON.parse(chatHistoryStr);
    if (!Array.isArray(messages)) return chatHistoryStr;
    const stripped = messages.map((m) => {
      if (!m || !m.image) return m;
      const { image, ...rest } = m;
      return { ...rest, hadImage: true };
    });
    return JSON.stringify(stripped);
  } catch {
    return chatHistoryStr;
  }
}

export function useBackup() {
  const [lastBackup, setLastBackup] = useLocalStorage('pump-last-backup', null);

  const exportData = () => {
    const data = {
      version: 2,
      exportedAt: new Date().toISOString(),
      profile: localStorage.getItem('pump-user-profile'),
      aiSettings: localStorage.getItem('pump-ai-settings'),
      weightHistory: localStorage.getItem('pump-weight-history'),
      measurementHistory: localStorage.getItem('pump-measurement-history'),
      foodLibrary: localStorage.getItem('pump-food-library'),
      nutritionLogs: localStorage.getItem('pump-nutrition-logs'),
      workoutLogs: localStorage.getItem('pump-workout-logs'),
      workoutSchedule: localStorage.getItem('pump-workout-schedule'),
      workoutTemplates: localStorage.getItem('pump-workout-templates'),
      completedWorkouts: localStorage.getItem('pump-completed-workouts'),
      prs: localStorage.getItem('pump-prs'),
      chatHistory: stripChatImages(localStorage.getItem('pump-chat-history')),
      coachMemories: localStorage.getItem('pump-coach-memories'),
      docChat: localStorage.getItem('pump-doc-chat'),
      docLongterm: localStorage.getItem('pump-doc-longterm'),
      docSessions: localStorage.getItem('pump-doc-sessions'),
      docSystemPrompt: localStorage.getItem('pump-doc-system-prompt'),
      coachSystemPrompt: localStorage.getItem('pump-coach-system-prompt'),
      // Garmin key and cache are deliberately left out of backups.
      energyOverrides: localStorage.getItem('pump-energy-overrides'),
      checkin: localStorage.getItem('pump-checkin'),
      reminderTimes: localStorage.getItem('pump-reminder-times'),
      scheduleView: localStorage.getItem('pump-schedule-view'),
      waterLogs: localStorage.getItem('pump-water-logs'),
      setupChat: localStorage.getItem('pump-setup-chat'),
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pump-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);

    setLastBackup(new Date().toISOString());
  };

  const importData = async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        let data;
        try {
          data = JSON.parse(e.target.result);
        } catch {
          reject(new Error('Invalid backup file'));
          return;
        }

        // Map backup field → localStorage key. Ordered so the critical,
        // small keys (profile, schedule, measurements) are written FIRST —
        // a quota failure on a large key (chatHistory) must never block them.
        const KEY_MAP = [
          ['profile', 'pump-user-profile'],
          ['aiSettings', 'pump-ai-settings'],
          ['weightHistory', 'pump-weight-history'],
          ['measurementHistory', 'pump-measurement-history'],
          ['foodLibrary', 'pump-food-library'],
          ['workoutSchedule', 'pump-workout-schedule'],
          ['workoutTemplates', 'pump-workout-templates'],
          ['completedWorkouts', 'pump-completed-workouts'],
          ['prs', 'pump-prs'],
          ['workoutLogs', 'pump-workout-logs'],
          ['nutritionLogs', 'pump-nutrition-logs'],
          ['coachMemories', 'pump-coach-memories'],
          ['docChat', 'pump-doc-chat'],
          ['docLongterm', 'pump-doc-longterm'],
          ['docSessions', 'pump-doc-sessions'],
          ['docSystemPrompt', 'pump-doc-system-prompt'],
          ['energyOverrides', 'pump-energy-overrides'],
          ['checkin', 'pump-checkin'],
          ['reminderTimes', 'pump-reminder-times'],
          ['scheduleView', 'pump-schedule-view'],
          ['waterLogs', 'pump-water-logs'],
          ['setupChat', 'pump-setup-chat'],
          ['coachSystemPrompt', 'pump-coach-system-prompt'],
          // chatHistory LAST: it's the largest and least critical. Strip any
          // base64 images so an old (pre-v2) backup can't blow the quota.
          ['chatHistory', 'pump-chat-history'],
        ];

        const skipped = [];
        for (const [field, lsKey] of KEY_MAP) {
          if (data[field] == null) continue;
          const valueToStore = field === 'chatHistory' ? stripChatImages(data[field]) : data[field];
          try {
            localStorage.setItem(lsKey, valueToStore);
          } catch (err) {
            // Quota or other write error on this key — record and keep going
            // so the rest of the restore (and the reload) still happens.
            console.error(`Restore: failed to write ${lsKey}:`, err);
            skipped.push(field);
          }
        }

        // Setup isn't needed any more, so forget any half-finished answers
        if (data.profile != null) clearSetupDraft();

        resolve({ success: true, exportedAt: data.exportedAt, skipped });
      };

      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  };

  const clearAllData = async () => {
    // Stop reminders while this device's id is still known.
    await disableReminders().catch(() => {});
    const keys = [
      'pump-user-profile',
      'pump-garmin-settings',
      'pump-garmin-cache',
      'pump-checkin',
      'pump-reminder-times',
      'pump-schedule-view',
      'pump-water-logs',
      'pump-setup-chat',
      'pump-setup-draft',
      'pump-reminders',
      'pump-energy-overrides',
      'pump-ai-settings',
      'pump-weight-history',
      'pump-measurement-history',
      'pump-food-library',
      'pump-nutrition-logs',
      'pump-workout-logs',
      'pump-workout-schedule',
      'pump-workout-templates',
      'pump-completed-workouts',
      'pump-prs',
      'pump-chat-history',
      'pump-coach-memories',
      'pump-doc-chat',
      'pump-doc-longterm',
      'pump-doc-sessions',
      'pump-doc-system-prompt',
      'pump-coach-system-prompt',
      'pump-last-backup',
    ];
    keys.forEach((key) => localStorage.removeItem(key));
  };

  const needsBackupReminder = () => {
    if (!lastBackup) return true;
    const daysSinceBackup = Math.floor(
      (Date.now() - new Date(lastBackup).getTime()) / (1000 * 60 * 60 * 24)
    );
    return daysSinceBackup >= 7;
  };

  return { exportData, importData, clearAllData, lastBackup, needsBackupReminder };
}
