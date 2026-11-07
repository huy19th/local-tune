import type { ComponentType } from 'react'
import { ThemeOption } from './options/ThemeOption'
import { AccentFromCoverOption } from './options/AccentFromCoverOption'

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
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    id: 'appearance',
    title: 'Appearance',
    options: [
      // REQ-UI-005 to REQ-UI-009, in requirement order.
      ThemeOption, // REQ-UI-005
      AccentFromCoverOption, // REQ-UI-007
    ],
  },
]
