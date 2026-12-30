import { useState, useEffect } from 'react';
import {
  HouseIcon, BowlFoodIcon, CalendarBlankIcon, BrainIcon, DotsThreeIcon, ChatCircleIcon, ChartBarIcon, GearIcon,
  CaretRightIcon,
} from '@phosphor-icons/react';
import Dashboard from './components/Dashboard';
import Coach from './components/Coach';
import CoachOverlay, { CoachButton } from './components/CoachOverlay';
import Schedule from './components/Schedule';
import Progress from './components/Progress';
import SettingsView from './components/Settings';
import Nutrition from './components/Nutrition';
import Doc from './components/Doc';
import OnboardingWizard from './components/OnboardingWizard';
import { useUserProfile } from './hooks/useUserProfile';
import { useGarminAutoRefresh } from './hooks/useGarmin';
import { useReminderActions } from './hooks/useReminderActions';
import { OPEN_SETTINGS } from './utils/openSettings';
import MealLogger from './components/MealLogger';
import { BottomNav, BottomSheet, ToastHost, Wordmark } from './components/ui';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: <HouseIcon /> },
  { id: 'nutrition', label: 'Food', icon: <BowlFoodIcon /> },
  { id: 'schedule', label: 'Schedule', icon: <CalendarBlankIcon /> },
  { id: 'doc', label: 'Doc', icon: <BrainIcon /> },
  { id: 'more', label: 'More', icon: <DotsThreeIcon /> },
];

const MORE_ITEMS = [
  { id: 'coach', label: 'Coach', icon: ChatCircleIcon, desc: 'AI fitness coach' },
  { id: 'progress', label: 'Progress', icon: ChartBarIcon, desc: 'Outcomes, drivers and records' },
  { id: 'settings', label: 'Settings', icon: GearIcon, desc: 'Profile, goal & AI config' },
];

function App() {
  useGarminAutoRefresh();
  const { logRequested, clearLogRequest } = useReminderActions();
  const { profile } = useUserProfile();
  const needsOnboarding = !profile.onboardingComplete;

  const [activeView, setActiveView] = useState(() => {
    if (needsOnboarding) return 'onboarding';
    return 'dashboard';
  });
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);
  const [showCoachModal, setShowCoachModal] = useState(false);
  const [settingsSection, setSettingsSection] = useState(null);

  useEffect(() => {
    const open = (e) => {
      setSettingsSection(e.detail);
      setActiveView('settings');
      setShowMoreDrawer(false);
      setShowCoachModal(false);
    };
    window.addEventListener(OPEN_SETTINGS, open);
    return () => window.removeEventListener(OPEN_SETTINGS, open);
  }, []);

  const handleOnboardingComplete = () => setActiveView('coach');
  const handleOnboardingSkip = () => setActiveView('settings');

  useEffect(() => {
    if (needsOnboarding && activeView === 'dashboard') {
      setActiveView('onboarding');
    }
  }, [needsOnboarding, activeView]);

  const handleNavClick = (id) => {
    if (id === 'more') {
      setShowMoreDrawer(true);
    } else {
      setActiveView(id);
      setShowMoreDrawer(false);
      setShowCoachModal(false);
    }
  };

  const handleMoreItemClick = (id) => {
    setSettingsSection(null);
    setActiveView(id);
    setShowMoreDrawer(false);
    setShowCoachModal(false);
  };

  const handleCoachBubbleClick = () => {
    setShowCoachModal(true);
    setShowMoreDrawer(false);
  };

  const renderView = () => {
    if (activeView === 'onboarding') return <OnboardingWizard onComplete={handleOnboardingComplete} onSkip={handleOnboardingSkip} />;
    switch (activeView) {
      case 'dashboard': return <Dashboard onNavigate={setActiveView} onOpenCoach={() => setShowCoachModal(true)} />;
      case 'nutrition': return <Nutrition />;
      case 'coach': return <Coach />;
      case 'schedule': return <Schedule onNavigate={setActiveView} onOpenCoach={() => setShowCoachModal(true)} />;
      case 'progress': return <Progress onNavigate={setActiveView} />;
      case 'settings': return <SettingsView openSection={settingsSection} />;
      case 'doc': return <Doc />;
      default: return <Dashboard onNavigate={setActiveView} />;
    }
  };

  if (activeView === 'onboarding') {
    return (
      <div className="flex flex-col h-full bg-bg">
        <OnboardingWizard onComplete={handleOnboardingComplete} onSkip={handleOnboardingSkip} />
      </div>
    );
  }

  // Hide floating bubble on doc, settings, onboarding, and when coach modal is open
  // Also hide when navigated to coach via More drawer
  const showCoachBubble = activeView !== 'doc' && activeView !== 'coach' && activeView !== 'settings' && activeView !== 'onboarding' && !showCoachModal;

  return (
    <div className="flex flex-col h-full bg-bg">
      <main className="satis-screen flex-1 overflow-y-auto pb-26">
        {renderView()}
      </main>

      {/* Floating Coach bubble */}
      {showCoachBubble && <CoachButton onClick={handleCoachBubbleClick} className="bottom-26 z-40" />}

      {/* Opened by tapping a food reminder */}
      {logRequested && <MealLogger onClose={clearLogRequest} />}

      {/* Coach modal overlay — slide up over current tab */}
      {showCoachModal && <CoachOverlay onClose={() => setShowCoachModal(false)} className="z-[60]" />}

      <ToastHost />

      <div className="fixed bottom-0 left-0 right-0 z-50">
        <BottomNav items={NAV_ITEMS} activeId={showMoreDrawer ? 'more' : activeView} onChange={handleNavClick} />
      </div>

      <BottomSheet
        open={showMoreDrawer}
        title={<Wordmark size={24} />}
        label="More"
        onClose={() => setShowMoreDrawer(false)}
      >
        {MORE_ITEMS.map(({ id, label, icon: Icon, desc }) => (
          <button
            key={id}
            onClick={() => handleMoreItemClick(id)}
            aria-current={activeView === id ? 'page' : undefined}
            className={`w-full flex items-center gap-4 px-2 py-3.5 rounded-xl text-left hover:bg-surface ${
              activeView === id ? 'bg-surface' : ''
            }`}
          >
            <Icon size={24} className="text-accent shrink-0" />
            <span className="flex-1">
              <span className="block text-sm font-medium text-text-strong">{label}</span>
              <span className="block text-xs text-text-muted">{desc}</span>
            </span>
            <CaretRightIcon size={18} className="text-text-dim shrink-0" />
          </button>
        ))}
      </BottomSheet>
    </div>
  );
}

export default App;
