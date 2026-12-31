import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { upgradeSavedProfile } from './hooks/useUserProfile'
import { withoutOldExtras } from './utils/dataSchemas'

// Run on every start, so restoring an old backup doesn't bring them back
const TEMPLATES_KEY = 'pump-workout-templates'
try {
  const saved = localStorage.getItem(TEMPLATES_KEY)
  const cleaned = saved && JSON.stringify(withoutOldExtras(JSON.parse(saved)))
  if (cleaned && cleaned !== saved) localStorage.setItem(TEMPLATES_KEY, cleaned)
} catch { /* unreadable data is left as it is */ }

upgradeSavedProfile()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
