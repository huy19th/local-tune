import { usePreference } from '../../../app/preferences'
import { Switch } from '../../../ui/OptionControls'
import { ACCENT_FROM_COVER } from '../../accent/coverAccent'

/**
 * Settings → Appearance: "Accent from cover art", off by default. Applied by `startCoverAccent()`.
 *
 * @requirement REQ-UI-007
 * @see docs/srs/07-ui.md
 */
export function AccentFromCoverOption() {
  const [checked, setChecked] = usePreference(ACCENT_FROM_COVER)
  return (
    <Switch
      label="Accent from cover art"
      description="Buttons, the seek bar and highlights take their color from the cover of the song that is playing."
      checked={checked}
      onChange={setChecked}
    />
  )
}
