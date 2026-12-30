import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { withoutStrengthApp } from './utils/dataSchemas'

// Run on every start, so restoring an old backup doesn't bring the line back
const TEMPLATES_KEY = 'pump-workout-templates'
try {
  const saved = localStorage.getItem(TEMPLATES_KEY)
  if (saved?.includes('SB Strength')) localStorage.setItem(TEMPLATES_KEY, JSON.stringify(withoutStrengthApp(JSON.parse(saved))))
} catch { /* unreadable data is left as it is */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
