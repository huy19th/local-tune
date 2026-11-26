import { useId } from 'react'
import { usePreference } from '../../../app/preferences'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'
import { EFFECT, EFFECT_AMOUNT, EFFECT_HINTS, EFFECT_LABELS, EFFECTS, type Effect } from '../../audio/effects'
import { connectSoundIfNeeded } from '../../audio/sound'
import { keepArrowKeys } from '../../../ui/keys'
import '../../audio/sound.css'

const CHOICES: readonly Choice<Effect>[] = EFFECTS.map((value) => ({ value, label: EFFECT_LABELS[value] }))

/**
 * Settings → Sound → Effect: Off (default), Lo-fi, Reverb, Slowed + reverb, Nightcore, 8D or Karaoke, one at a time,
 * with an Amount slider. Remembered on this device.
 *
 * @requirement REQ-AUD-002
 * @see docs/srs/09-audio.md
 */
export function EffectOption() {
  const [effect, setEffect] = usePreference(EFFECT)
  const [amount, setAmount] = usePreference(EFFECT_AMOUNT)
  const id = useId()
  return (
    <div className="option-stack option-effect">
      <ChoiceGroup
        label="Effect"
        description={effect === 'off' ? 'Change how every song sounds.' : EFFECT_HINTS[effect]}
        choices={CHOICES}
        value={effect}
        onChange={(next) => {
          setEffect(next)
          connectSoundIfNeeded()
        }}
      />
      {effect !== 'off' && (
        <div className="effect-amount" onKeyDown={keepArrowKeys}>
          <label htmlFor={id}>Amount</label>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            step={5}
            value={amount}
            aria-valuetext={`${amount}%`}
            onChange={(e) => setAmount(Number(e.currentTarget.value))}
          />
          <output htmlFor={id}>{amount}%</output>
        </div>
      )}
    </div>
  )
}
