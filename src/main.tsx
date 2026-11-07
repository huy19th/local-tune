import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './app/App'
import { followThemePreference } from './app/theme'
import { playerStore } from './features/player/player'
import { registerServiceWorker } from './platform/serviceWorker'
import './ui/styles.css'
import './features/accent/coverAccent.css'
import { startCoverAccent } from './features/accent/coverAccent'

void playerStore.getState().init()
followThemePreference() // REQ-UI-005; index.html applies it before the first paint
startCoverAccent() // REQ-UI-007
registerServiceWorker({ registerSW }) // REQ-UI-011; a no-op on the dev server

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
