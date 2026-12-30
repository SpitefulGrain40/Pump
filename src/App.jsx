import { useState, useEffect } from 'react';
import {
  HouseIcon, BowlFoodIcon, CalendarBlankIcon, BrainIcon, DotsThreeIcon, ChatCircleIcon, ChartBarIcon, GearIcon,
  CaretDownIcon, CaretRightIcon,
} from '@phosphor-icons/react';
import Dashboard from './components/Dashboard';
import Coach from './components/Coach';
import Schedule from './components/Schedule';
import Progress from './components/Progress';
import SettingsView from './components/Settings';
import Nutrition from './components/Nutrition';
import Doc from './components/Doc';
import OnboardingWizard from './components/OnboardingWizard';
import { useUserProfile } from './hooks/useUserProfile';
import { useGarminAutoRefresh } from './hooks/useGarmin';
import { useReminderActions } from './hooks/useReminderActions';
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
      case 'settings': return <SettingsView />;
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
      <main className="flex-1 overflow-y-auto pb-26">
        {renderView()}
      </main>

      {/* Floating Coach bubble */}
      {showCoachBubble && (
        <button
          onClick={handleCoachBubbleClick}
          className="fixed bottom-26 right-4 z-40 w-12 h-12 bg-accent rounded-full flex items-center justify-center shadow-lg"
          aria-label="Ask Coach"
        >
          <ChatCircleIcon size={24} className="text-on-success" />
        </button>
      )}

      {/* Opened by tapping a food reminder */}
      {logRequested && <MealLogger onClose={clearLogRequest} />}

      {/* Coach modal overlay — slide up over current tab */}
      {showCoachModal && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-bg animate-slide-up">
          <div className="flex items-center justify-between px-4 pt-3 pb-1 border-b border-border">
            <button
              onClick={() => setShowCoachModal(false)}
              className="p-2 text-text-muted hover:text-text rounded-lg"
              aria-label="Close Coach"
            >
              <CaretDownIcon size={22} />
            </button>
            <span className="text-xs text-text-muted">Coach</span>
            <div className="w-10" />
          </div>
          <div className="flex-1 overflow-hidden">
            <Coach onClose={() => setShowCoachModal(false)} />
          </div>
        </div>
      )}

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
