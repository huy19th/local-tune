import { booleanPreference } from '../../app/preferences'

/**
 * Which extra buttons the player bar and the full-screen player show (Settings → Player buttons). Play, Previous,
 * Next, shuffle, loop, seek, volume and Queue are always shown. Speed and the sleep timer are rarely used, so they
 * are hidden by default (design principle 3, `docs/design-system.md`).
 *
 * @requirement REQ-UI-025
 * @see docs/srs/07-ui.md
 */
export const SHOW_SPEED = booleanPreference('button-speed', false)
export const SHOW_SLEEP_TIMER = booleanPreference('button-sleep-timer', false)
export const SHOW_SOUND = booleanPreference('button-sound', true)
export const SHOW_LYRICS = booleanPreference('button-lyrics', true)
