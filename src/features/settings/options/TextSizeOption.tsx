import { TEXT_SIZE, type TextSize } from '../../../app/display'
import { usePreference } from '../../../app/preferences'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'

const CHOICES: readonly Choice<TextSize>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
  { value: 'larger', label: 'Larger' },
]

/**
 * Settings → Appearance → Text size: Normal, Large (112.5%) or Larger (125%).
 *
 * @requirement REQ-UI-006
 * @see docs/srs/07-ui.md
 */
export function TextSizeOption() {
  const [value, setValue] = usePreference(TEXT_SIZE)
  return (
    <ChoiceGroup
      label="Text size"
      description="Makes text and the controls around it larger. The browser's zoom still works on top."
      choices={CHOICES}
      value={value}
      onChange={setValue}
    />
  )
}
