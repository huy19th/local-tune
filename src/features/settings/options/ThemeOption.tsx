import { usePreference } from '../../../app/preferences'
import { THEME, type Theme } from '../../../app/theme'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'

/**
 * Settings → Appearance → Theme: System (default), Light or Dark.
 *
 * @requirement REQ-UI-005
 * @see docs/srs/07-ui.md
 */

const CHOICES: readonly Choice<Theme>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function ThemeOption() {
  const [theme, setTheme] = usePreference(THEME)
  return <ChoiceGroup label="Theme" choices={CHOICES} value={theme} onChange={setTheme} />
}
