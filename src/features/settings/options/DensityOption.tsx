import { DENSITY, type Density } from '../../../app/display'
import { usePreference } from '../../../app/preferences'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'

const CHOICES: readonly Choice<Density>[] = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
]

/**
 * Settings → Appearance → Density: Comfortable or Compact song lists and card grids.
 *
 * @requirement REQ-UI-006
 * @see docs/srs/07-ui.md
 */
export function DensityOption() {
  const [value, setValue] = usePreference(DENSITY)
  return (
    <ChoiceGroup
      label="Density"
      description="Compact fits more songs and albums on screen."
      choices={CHOICES}
      value={value}
      onChange={setValue}
    />
  )
}
