import type { ComponentType } from 'react'
import { ThemeOption } from './options/ThemeOption'
import { DensityOption } from './options/DensityOption'
import { TextSizeOption } from './options/TextSizeOption'
import { AccentFromCoverOption } from './options/AccentFromCoverOption'
import { SkinOption } from './options/SkinOption'
import { VisualizerOption } from './options/VisualizerOption'
import { EqualizerOption } from './options/EqualizerOption'
import { EffectOption } from './options/EffectOption'

/**
 * The groups of the Settings page and the options in each, in display order. To add an option, write it as its
 * own component in `options/` (a `ChoiceGroup` or `Switch` from `src/ui/OptionControls.tsx`, reading and writing
 * its value with `usePreference()` from `src/app/preferences.ts`), then import it here and list it in its group.
 *
 * @requirement REQ-UI-004
 * @requirement REQ-AUD-001
 * @requirement REQ-AUD-002
 * @see docs/srs/07-ui.md
 * @see docs/srs/09-audio.md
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
      TextSizeOption, // REQ-UI-006
      DensityOption, // REQ-UI-006
      AccentFromCoverOption, // REQ-UI-007
      SkinOption, // REQ-UI-008
      VisualizerOption, // REQ-UI-009
    ],
  },
  {
    id: 'sound',
    title: 'Sound',
    options: [
      EqualizerOption, // REQ-AUD-001
      EffectOption, // REQ-AUD-002
    ],
  },
]
