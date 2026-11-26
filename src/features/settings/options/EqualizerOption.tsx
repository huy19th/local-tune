import { useId } from 'react'
import { usePreference } from '../../../app/preferences'
import { keepArrowKeys } from '../../../ui/keys'
import { Switch } from '../../../ui/OptionControls'
import { connectSoundIfNeeded } from '../../audio/sound'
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
} from '../../audio/equalizer'
import '../../audio/sound.css'

const bandLabel = (hz: number) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`)
const dbText = (db: number) => `${db > 0 ? '+' : ''}${db} dB`

/**
 * Settings → Sound → Equalizer: on/off (off by default), a preset, a preamp and 10 band sliders, and Reset.
 * Changes are heard at once and remembered on this device, for every song.
 *
 * @requirement REQ-AUD-001
 * @see docs/srs/09-audio.md
 */
export function EqualizerOption() {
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
    <div className="option-stack option-equalizer">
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
