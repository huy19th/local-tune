import { useId, useRef, useState } from 'react'
import { usePreference } from '../../app/preferences'
import { SlidersIcon } from '../../ui/icons'
import { keepArrowKeys } from '../../ui/keys'
import { ChoiceGroup, Switch, type Choice } from '../../ui/OptionControls'
import { Popover } from '../../ui/Popover'
import { EFFECT, EFFECT_AMOUNT, EFFECT_AMOUNT_HINTS, EFFECT_HINTS, EFFECT_LABELS, EFFECTS, soundSummary, type Effect } from './effects'
import {
  EQ_BANDS,
  EQ_ENABLED,
  EQ_MAX_DB,
  EQ_MIN_DB,
  EQ_PRESETS,
  EQ_SETTINGS,
  FLAT,
  parseEq,
  presetNameOf,
  serializeEq,
  type EqSettings,
} from './equalizer'
import { connectSoundIfNeeded } from './sound'
import './sound.css'

const bandLabel = (hz: number) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`)
const dbText = (db: number) => `${db > 0 ? '+' : ''}${db} dB`

/**
 * The Sound button in the player bar and the phone player sheet: highlighted while the equalizer or an effect is on,
 * it opens every sound setting in a popup (the only place for them).
 *
 * @requirement REQ-AUD-003
 * @see docs/srs/09-audio.md
 */
export function SoundButton() {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [eqOn] = usePreference(EQ_ENABLED)
  const [raw] = usePreference(EQ_SETTINGS)
  const [effect] = usePreference(EFFECT)
  const summary = soundSummary(eqOn, presetNameOf(parseEq(raw) ?? FLAT), effect)
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={eqOn || effect !== 'off' ? 'icon-button toggle is-active' : 'icon-button toggle'}
        aria-label={summary}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={summary}
        onClick={() => setOpen(!open)}
      >
        <SlidersIcon />
      </button>
      {open && (
        <Popover anchor={buttonRef} label="Sound" className="sound-popover" onClose={() => setOpen(false)}>
          <h2 className="sound-title">Sound</h2>
          <EqualizerSettings />
          <EffectSettings />
        </Popover>
      )}
    </>
  )
}

/**
 * The equalizer: on/off (off by default), a preset, Reset, the preamp and the 10 band sliders.
 *
 * @requirement REQ-AUD-001
 * @requirement REQ-AUD-003
 * @see docs/srs/09-audio.md
 */
function EqualizerSettings() {
  const [enabled, setEnabled] = usePreference(EQ_ENABLED)
  const [raw, setRaw] = usePreference(EQ_SETTINGS)
  const settings = parseEq(raw) ?? FLAT
  const preset = presetNameOf(settings)
  const id = useId()

  const save = (next: EqSettings) => {
    setRaw(serializeEq(next))
    connectSoundIfNeeded()
  }

  return (
    <div className="sound-section">
      <Switch
        label="Equalizer"
        description="Adjust the bass, treble and the frequencies in between, for every song."
        checked={enabled}
        onChange={(on) => {
          setEnabled(on)
          connectSoundIfNeeded()
        }}
      />
      {enabled && (
        <div className="eq" role="group" aria-label="Equalizer settings">
          <div className="eq-toolbar">
            <label htmlFor={`${id}-preset`}>Preset</label>
            <select
              id={`${id}-preset`}
              value={preset}
              onChange={(e) => {
                const picked = EQ_PRESETS.find((p) => p.name === e.currentTarget.value)
                if (picked) save(picked.settings)
              }}
            >
              {EQ_PRESETS.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
              {preset === 'Custom' && <option value="Custom">Custom</option>}
            </select>
            <button type="button" onClick={() => save(FLAT)} disabled={preset === 'Flat'}>
              Reset
            </button>
          </div>
          <div className="eq-sliders" onKeyDown={keepArrowKeys}>
            <EqSlider label="Preamp" value={settings.preamp} onChange={(preamp) => save({ ...settings, preamp })} wide />
            {EQ_BANDS.map((hz, i) => (
              <EqSlider
                key={hz}
                label={bandLabel(hz)}
                value={settings.gains[i] ?? 0}
                onChange={(db) => save({ ...settings, gains: settings.gains.map((g, j) => (j === i ? db : g)) })}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function EqSlider({ label, value, onChange, wide }: { label: string; value: number; onChange(db: number): void; wide?: boolean }) {
  const id = useId()
  return (
    <div className={wide ? 'eq-band eq-preamp' : 'eq-band'}>
      <output htmlFor={id} className="eq-value">
        {dbText(value)}
      </output>
      <input
        id={id}
        type="range"
        min={EQ_MIN_DB}
        max={EQ_MAX_DB}
        step={1}
        value={value}
        aria-label={label}
        aria-valuetext={dbText(value)}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
      <label htmlFor={id} className="eq-label">
        {label}
      </label>
    </div>
  )
}

const CHOICES: readonly Choice<Effect>[] = EFFECTS.map((value) => ({ value, label: EFFECT_LABELS[value] }))

/**
 * The effect: Off (default), Lo-fi, Reverb, Slowed + reverb, Nightcore, 8D or Karaoke, one at a time, with an Amount
 * slider and a line saying what Amount changes for that effect.
 *
 * @requirement REQ-AUD-002
 * @requirement REQ-AUD-003
 * @see docs/srs/09-audio.md
 */
function EffectSettings() {
  const [effect, setEffect] = usePreference(EFFECT)
  const [amount, setAmount] = usePreference(EFFECT_AMOUNT)
  const id = useId()
  return (
    <div className="sound-section">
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
        <div className="effect-amount-block">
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
              aria-describedby={`${id}-hint`}
              onChange={(e) => setAmount(Number(e.currentTarget.value))}
            />
            <output htmlFor={id}>{amount}%</output>
          </div>
          <p id={`${id}-hint`} className="effect-amount-hint muted">
            {EFFECT_AMOUNT_HINTS[effect]}
          </p>
        </div>
      )}
    </div>
  )
}
