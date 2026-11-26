/**
 * The Mood visualizer's rules: what it measures in the sound as the song plays, and which mood that gives.
 * No machine learning and no analysis of the whole song in advance. Pure, so it is unit-tested without audio.
 *
 * - Loudness (energy) and brightness (spectral centroid) are smoothed over ~2.5 s, so the mood changes gradually.
 * - Four moods, from loudness × brightness:
 *   quiet + dark → calm, quiet + bright → dreamy, loud + bright → energetic, loud + dark → intense.
 * - Beats: a jump in bass energy above its recent average; at most one every 350 ms, so effects never flash more
 *   than 3 times a second.
 * - Drop: loudness over the last ~0.3 s rising well above the slow average after a quieter part; then 6 s of rest.
 *
 * @requirement REQ-UI-013
 * @see docs/srs/07-ui.md
 */

export const MOODS = ['calm', 'dreamy', 'energetic', 'intense'] as const
export type Mood = (typeof MOODS)[number]

export interface Features {
  /** Overall loudness, 0–1. */
  energy: number
  bass: number
  mid: number
  treble: number
  /** Spectral centroid on a log scale from 60 Hz (0) to 8 kHz (1). */
  brightness: number
}

/** Loudness and brightness that split the moods. */
export const LOUD = 0.32
export const BRIGHT = 0.42

const BASS_TOP_HZ = 250
const MID_TOP_HZ = 2000
const TOP_HZ = 12000

/** Measures one frame of the analyser's frequency data (0–255 per bin). */
export function featuresOf(freq: Uint8Array, sampleRate: number): Features {
  const binHz = sampleRate / 2 / freq.length
  let bass = 0
  let bassN = 0
  let mid = 0
  let midN = 0
  let treble = 0
  let trebleN = 0
  let weighted = 0
  let total = 0
  for (let i = 1; i < freq.length; i++) {
    const hz = i * binHz
    if (hz > TOP_HZ) break
    const v = (freq[i] ?? 0) / 255
    if (hz < BASS_TOP_HZ) {
      bass += v
      bassN++
    } else if (hz < MID_TOP_HZ) {
      mid += v
      midN++
    } else {
      treble += v
      trebleN++
    }
    const power = v * v
    weighted += power * hz
    total += power
  }
  bass /= bassN || 1
  mid /= midN || 1
  treble /= trebleN || 1
  const energy = Math.min(1, 0.45 * bass + 0.35 * mid + 0.2 * treble)
  const centroid = total > 0 ? weighted / total : 60
  const brightness = Math.max(0, Math.min(1, Math.log(centroid / 60) / Math.log(8000 / 60)))
  return { energy, bass, mid, treble, brightness }
}

export function moodOf(energy: number, brightness: number): Mood {
  if (energy < LOUD) return brightness < BRIGHT ? 'calm' : 'dreamy'
  return brightness < BRIGHT ? 'intense' : 'energetic'
}

export interface MoodState {
  /** How much each mood shows, summing to 1; moves toward the current mood over a few seconds. */
  weights: Record<Mood, number>
  /** The smoothed loudness, brightness and bass. */
  energy: number
  brightness: number
  bass: number
  /** A beat in this frame. */
  beat: boolean
  /** A drop in this frame. */
  drop: boolean
}

const SLOW = 2.5 // s
const FAST = 0.3 // s
const CROSSFADE = 3 // s
export const MIN_BEAT_GAP = 350 // ms
const DROP_REST = 6000 // ms

/** Moves `from` toward `to` as an exponential average with time constant `tau`, over `dt` seconds. */
const follow = (from: number, to: number, dt: number, tau: number) => from + (to - from) * (1 - Math.exp(-dt / tau))

export class MoodTracker {
  private state: MoodState = {
    weights: { calm: 1, dreamy: 0, energetic: 0, intense: 0 },
    energy: 0,
    brightness: 0,
    bass: 0,
    beat: false,
    drop: false,
  }
  private fastEnergy = 0
  private bassAverage = 0
  private lastBeat = -Infinity
  private lastDrop = -Infinity
  private quietSince = 0

  /** Takes one frame's features, `dt` seconds after the last, at `now` ms. */
  update(f: Features, dt: number, now: number): MoodState {
    const s = this.state
    const step = Math.min(dt, 0.25) // a long pause (hidden tab) doesn't jump the averages
    s.energy = follow(s.energy, f.energy, step, SLOW)
    s.brightness = follow(s.brightness, f.brightness, step, SLOW)
    s.bass = follow(s.bass, f.bass, step, FAST)
    this.fastEnergy = follow(this.fastEnergy, f.energy, step, FAST)

    // Beat: bass well above its ~1 s average.
    s.beat = false
    if (f.bass > this.bassAverage * 1.35 + 0.04 && f.bass > 0.25 && now - this.lastBeat >= MIN_BEAT_GAP) {
      s.beat = true
      this.lastBeat = now
    }
    this.bassAverage = follow(this.bassAverage, f.bass, step, 1)

    // Drop: loud now after at least 2 s quieter than the threshold.
    s.drop = false
    if (this.fastEnergy < LOUD) this.quietSince ||= now
    const quietLongEnough = this.quietSince > 0 && now - this.quietSince >= 2000
    if (quietLongEnough && this.fastEnergy > s.energy + 0.18 && this.fastEnergy >= LOUD && now - this.lastDrop >= DROP_REST) {
      s.drop = true
      this.lastDrop = now
      this.quietSince = 0
    }
    if (this.fastEnergy >= LOUD + 0.1) this.quietSince = 0

    const target = moodOf(s.energy, s.brightness)
    let sum = 0
    for (const mood of MOODS) {
      s.weights[mood] = follow(s.weights[mood], mood === target ? 1 : 0, step, CROSSFADE / 3)
      sum += s.weights[mood]
    }
    for (const mood of MOODS) s.weights[mood] /= sum || 1
    return s
  }
}
