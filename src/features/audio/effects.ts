import { choicePreference, PREFERENCE_PREFIX, type Preference } from '../../app/preferences'

/**
 * The sound effects: which one is on, how strong, and the speed the speed-changing ones set. Pure, so it is
 * unit-tested without Web Audio.
 *
 * @requirement REQ-AUD-002
 * @see docs/srs/09-audio.md
 */

export const EFFECTS = ['off', 'lofi', 'reverb', 'slowed', 'nightcore', '8d', 'karaoke'] as const
export type Effect = (typeof EFFECTS)[number]

export const EFFECT_LABELS: Record<Effect, string> = {
  off: 'Off',
  lofi: 'Lo-fi',
  reverb: 'Reverb',
  slowed: 'Slowed + reverb',
  nightcore: 'Nightcore',
  '8d': '8D',
  karaoke: 'Karaoke',
}

export const EFFECT_HINTS: Record<Effect, string> = {
  off: '',
  lofi: 'Muffled tone, vinyl crackle and a slight tape wobble.',
  reverb: 'The sound of a large room.',
  slowed: 'Slower and deeper, with reverb.',
  nightcore: 'Faster and higher.',
  '8d': 'The sound slowly circles from left to right. Best with headphones.',
  karaoke: 'Makes the voice quieter. Only works on stereo songs with the vocals in the center.',
}

/** What the Amount slider changes, per effect (REQ-AUD-003). */
export const EFFECT_AMOUNT_HINTS: Record<Effect, string> = {
  off: '',
  lofi: 'Amount: how much crackle, muffle and wobble.',
  reverb: 'Amount: how much of the room you hear.',
  slowed: 'Amount: how much slower and deeper, down to 0.8x, and how much reverb.',
  nightcore: 'Amount: how much faster and higher, up to 1.25x.',
  '8d': 'Amount: how far the sound moves from side to side.',
  karaoke: 'Amount: how much quieter the voice gets.',
}

/** What the Sound button's tooltip says, e.g. "Sound: Rock, Reverb" or "Sound: off" (REQ-AUD-003). */
export function soundSummary(eqOn: boolean, preset: string, effect: Effect): string {
  const parts = [eqOn ? preset : null, effect === 'off' ? null : EFFECT_LABELS[effect]].filter(Boolean)
  return `Sound: ${parts.length > 0 ? parts.join(', ') : 'off'}`
}

export const EFFECT = choicePreference('effect', EFFECTS, 'off')

export const DEFAULT_AMOUNT = 60

/** How strong the effect is, 0–100 (%). */
export const EFFECT_AMOUNT: Preference<number> = {
  key: PREFERENCE_PREFIX + 'effect-amount',
  defaultValue: DEFAULT_AMOUNT,
  parse: (raw) => {
    const n = Number(raw)
    return raw.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 100 ? n : undefined
  },
  serialize: String,
}

/** At 100%: Slowed + reverb plays at 0.8x, Nightcore at 1.25x. */
const SLOWEST = 0.8
const FASTEST = 1.25

/** The speed the effect sets (rounded to 0.01), with the pitch following it; null when it leaves the speed alone. */
export function effectSpeed(effect: Effect, amount: number): number | null {
  const a = Math.max(0, Math.min(100, amount)) / 100
  if (effect === 'slowed') return Math.round((1 - (1 - SLOWEST) * a) * 100) / 100
  if (effect === 'nightcore') return Math.round((1 + (FASTEST - 1) * a) * 100) / 100
  return null
}

/** Whether the effect needs the Web Audio graph (Nightcore only changes the speed). */
export const effectNeedsGraph = (effect: Effect) => effect !== 'off' && effect !== 'nightcore'
