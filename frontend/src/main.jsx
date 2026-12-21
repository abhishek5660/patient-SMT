import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './member.js'
import App from './App.jsx'
import { registerWorker } from './pwa.js'
import { startStackedTables } from './stackedTables.js'

registerWorker()
startStackedTables()

// After a new deployment an open tab may ask for old files: reload once.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('reloadedAt') || 0)
  if (Date.now() - last > 10000) {
    sessionStorage.setItem('reloadedAt', String(Date.now()))
    window.location.reload()
  }
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
