import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { resetUnsavedPreferences } from '../app/preferences'

// Preferences that couldn't be saved live in memory for the "session" (REQ-UI-004); don't leak them between tests.
afterEach(resetUnsavedPreferences)
