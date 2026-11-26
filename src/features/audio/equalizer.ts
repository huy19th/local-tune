import { booleanPreference, PREFERENCE_PREFIX, type Preference } from '../../app/preferences'

/**
 * The equalizer's settings: on/off, a preamp and 10 bands, and the presets. Pure, so it is unit-tested
 * without Web Audio.
 *
 * @requirement REQ-AUD-001
 * @see docs/srs/09-audio.md
 */

/** Band centers in Hz. The first is a low shelf, the last a high shelf, the others peaks. */
export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const
export const EQ_MIN_DB = -12
export const EQ_MAX_DB = 12

export interface EqSettings {
  preamp: number
  /** One gain per band in `EQ_BANDS`, in dB. */
  gains: number[]
}

export const FLAT: EqSettings = { preamp: 0, gains: EQ_BANDS.map(() => 0) }

/**
 * Presets only shape the tone; none adds an effect. Each boosting preset lowers the preamp by about its biggest
 * boost, so it doesn't clip.
 */
export const EQ_PRESETS: readonly { name: string; settings: EqSettings }[] = [
  { name: 'Flat', settings: FLAT },
  { name: 'Bass boost', settings: { preamp: -6, gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] } },
  { name: 'Treble boost', settings: { preamp: -6, gains: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6] } },
  { name: 'Vocal', settings: { preamp: -4, gains: [-2, -2, -1, 1, 3, 4, 4, 3, 1, 0] } },
  { name: 'Rock', settings: { preamp: -5, gains: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5] } },
  { name: 'Pop', settings: { preamp: -5, gains: [-1, 0, 2, 4, 5, 4, 2, 0, -1, -1] } },
  { name: 'Jazz', settings: { preamp: -3, gains: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] } },
  { name: 'Classical', settings: { preamp: -4, gains: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4] } },
  { name: 'Electronic', settings: { preamp: -6, gains: [6, 5, 2, 0, -2, 1, 1, 2, 4, 5] } },
]

const clampDb = (value: number) => Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, Math.round(value)))

/** The preset these settings match, or "Custom". */
export function presetNameOf(settings: EqSettings): string {
  const same = (a: EqSettings) => a.preamp === settings.preamp && a.gains.every((g, i) => g === settings.gains[i])
  return EQ_PRESETS.find((p) => same(p.settings))?.name ?? 'Custom'
}

export const EQ_ENABLED = booleanPreference('equalizer', false)

/** Stored as "preamp,band1,…,band10" in whole dB. */
export const EQ_SETTINGS: Preference<string> = {
  key: PREFERENCE_PREFIX + 'equalizer-settings',
  defaultValue: serializeEq(FLAT),
  parse: (raw) => (parseEq(raw) ? raw : undefined),
  serialize: (value) => value,
}

export function serializeEq(settings: EqSettings): string {
  return [settings.preamp, ...settings.gains].map(clampDb).join(',')
}

/** The settings in a stored string, or null when it isn't valid. */
export function parseEq(raw: string): EqSettings | null {
  const numbers = raw.split(',').map(Number)
  if (numbers.length !== EQ_BANDS.length + 1 || numbers.some((n) => !Number.isInteger(n) || n < EQ_MIN_DB || n > EQ_MAX_DB)) {
    return null
  }
  return { preamp: numbers[0]!, gains: numbers.slice(1) }
}

/** The gains to apply: the settings when on, flat (no change) when off. */
export const effectiveEq = (enabled: boolean, settings: EqSettings): EqSettings => (enabled ? settings : FLAT)

/** Decibels as a gain factor. */
export const dbToGain = (db: number) => 10 ** (db / 20)
