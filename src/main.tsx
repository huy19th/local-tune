import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './app/App'
import { startDisplayPreferences } from './app/display'
import { followThemePreference } from './app/theme'
import { playerStore } from './features/player/player'
import { registerServiceWorker } from './platform/serviceWorker'
import { startLyrics } from './features/lyrics/store'
import { startNowPlaying } from './features/now-playing/store'
import { startSound } from './features/audio/sound'
import '@fontsource-variable/inter' // REQ-UI-024: the app font, bundled for offline use
import './ui/styles.css'
import './ui/display.css' // REQ-UI-006, after styles.css so it overrides it
import './features/accent/coverAccent.css'
import { startCoverAccent } from './features/accent/coverAccent'
import './features/skin/skins.css' // REQ-UI-008
import './ui/mobile.css' // REQ-UI-012, last: phone layout overrides

void playerStore.getState().init()
followThemePreference() // REQ-UI-005; index.html applies it before the first paint
startCoverAccent() // REQ-UI-007
startLyrics() // REQ-LYR-001
startNowPlaying() // REQ-UI-018
startSound() // REQ-AUD-001, REQ-AUD-002
registerServiceWorker({ registerSW }) // REQ-UI-011; a no-op on the dev server
startDisplayPreferences() // REQ-UI-006; before the app renders, see display.ts

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
