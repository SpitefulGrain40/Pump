import { useEffect, useRef, useState } from 'react';
import { UserIcon, RobotIcon, DatabaseIcon, InfoIcon, CaretDownIcon, PulseIcon, BellIcon } from '@phosphor-icons/react';
import { useSettings } from '../hooks/useSettings';
import AiSettings from './settings/AiSettings';
import DataSettings from './settings/DataSettings';
import GarminSettings from './settings/GarminSettings';
import ProfileSettings from './settings/ProfileSettings';
import ReminderSettings from './settings/ReminderSettings';
import { LINK } from './settings/parts';
import ScreenHeader from './ui/ScreenHeader';

const PROVIDER_NAMES = { cli: 'CLI (local development)', openrouter: 'OpenRouter', anthropic: 'Anthropic' };

// startOpen: sent here to change something in this section
function Section({ icon: Icon, title, description, startOpen = false, children }) {
  const [open, setOpen] = useState(startOpen);
  const button = useRef(null);
  useEffect(() => {
    if (!startOpen) return;
    button.current.focus({ preventScroll: true });
    button.current.scrollIntoView({ block: 'start' });
  }, [startOpen]);
  return (
    <div className="bg-surface-light border border-border rounded-2xl">
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full p-4 flex items-center gap-3 text-left">
        <span className="w-[38px] h-[38px] shrink-0 rounded-[11px] bg-surface text-accent flex items-center justify-center"><Icon size={20} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-[14.5px] font-medium text-text-strong">{title}</span>
          <span className="block text-xs text-text-muted">{description}</span>
        </span>
        <CaretDownIcon size={18} className={`shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-4 pt-1 pb-5">{children}</div>}
    </div>
  );
}

const Out = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{children}</a>;

function About() {
  return (
    <div className="space-y-3 text-[13px] leading-relaxed text-text-muted">
      <p><strong className="text-text-strong">Satis</strong> 1.0. Training, food and mental health in one place. Your history is stored on this device.</p>
      <p>
        UK food figures come from <Out href="https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid">CoFID</Out>, Public Health England. Contains public sector information licensed under
        the <Out href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</Out>.
      </p>
      <p>
        Barcodes and packaged foods come from <Out href="https://openfoodfacts.org">Open Food Facts</Out>, available under
        the <Out href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database Licence</Out>.
      </p>
    </div>
  );
}

export default function Settings({ openSection }) {
  const { aiSettings } = useSettings();
  return (
    <div className="px-5 pt-4 pb-20 space-y-3">
      <ScreenHeader title="Settings" subtitle="Your profile, connections and data" />
      <Section icon={UserIcon} title="Profile" description="Your body, goal and targets"><ProfileSettings /></Section>
      <Section icon={BellIcon} title="Food reminders" description="A nudge to log your meals"><ReminderSettings /></Section>
      <Section icon={PulseIcon} title="Garmin" description="Calories burned and workouts from your watch"><GarminSettings /></Section>
      <Section icon={RobotIcon} title="AI provider" description={PROVIDER_NAMES[aiSettings.provider] ?? PROVIDER_NAMES.anthropic} startOpen={openSection === 'ai'}><AiSettings /></Section>
      <Section icon={DatabaseIcon} title="Data" description="Back up, restore or clear"><DataSettings /></Section>
      <Section icon={InfoIcon} title="About" description="Version and food data credits"><About /></Section>
    </div>
  );
}
