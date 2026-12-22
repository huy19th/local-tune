import type { ComponentType } from 'react'
import { ThemeOption } from './options/ThemeOption'
import { DensityOption } from './options/DensityOption'
import { TextSizeOption } from './options/TextSizeOption'
import { AccentFromCoverOption } from './options/AccentFromCoverOption'
import { SkinOption } from './options/SkinOption'
import { PlayerButtonsOption } from './options/PlayerButtonsOption'
import { KeyboardShortcutsOption } from './options/KeyboardShortcutsOption'

/**
 * The groups of the Settings page and the options in each, in display order. To add an option, write it as its
 * own component in `options/` (a `ChoiceGroup` or `Switch` from `src/ui/OptionControls.tsx`, reading and writing
 * its value with `usePreference()` from `src/app/preferences.ts`), then import it here and list it in its group.
 *
 * @requirement REQ-UI-004
 * @see docs/srs/07-ui.md
 */

export interface SettingsGroup {
  /** Used for the heading's id. */
  id: string
  title: string
  options: ComponentType[]
  /** Left out in phone-sized windows, e.g. keyboard options on a device without a keyboard. */
  hideOnPhone?: boolean
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    id: 'appearance',
    title: 'Appearance',
    options: [
      // REQ-UI-005 to REQ-UI-008, in requirement order. The visualizer's style is chosen in the full-screen
      // player (REQ-UI-026).
      ThemeOption, // REQ-UI-005
      TextSizeOption, // REQ-UI-006
      DensityOption, // REQ-UI-006
      AccentFromCoverOption, // REQ-UI-007
      SkinOption, // REQ-UI-008
    ],
  },
  {
    id: 'player',
    title: 'Player',
    options: [PlayerButtonsOption], // REQ-UI-025
  },
  {
    id: 'keyboard',
    title: 'Keyboard',
    options: [KeyboardShortcutsOption], // REQ-UI-017
    hideOnPhone: true,
  },
]
