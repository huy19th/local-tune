import { describe, expect, it } from 'vitest'
import { BRIGHT, featuresOf, LOUD, MIN_BEAT_GAP, moodOf, MoodTracker, type Features } from './mood'

const SAMPLE_RATE = 48000
const BINS = 1024

/** Frequency data with `level` (0–255) between `fromHz` and `toHz`. */
function spectrum(parts: [fromHz: number, toHz: number, level: number][]): Uint8Array {
  const data = new Uint8Array(BINS)
  const binHz = SAMPLE_RATE / 2 / BINS
  for (const [from, to, level] of parts) {
    for (let i = Math.ceil(from / binHz); i <= Math.floor(to / binHz); i++) data[i] = level
  }
  return data
}

const features = (f: Partial<Features>): Features => ({ energy: 0, bass: 0, mid: 0, treble: 0, brightness: 0, ...f })

/** Feeds the tracker `seconds` of the same features at 60 frames a second; returns the last state and the beats seen. */
function run(tracker: MoodTracker, f: Features | ((frame: number) => Features), seconds: number, start = 0) {
  let state = tracker.update(typeof f === 'function' ? f(0) : f, 0, start)
  let beats = 0
  let drops = 0
  const frames = Math.round(seconds * 60)
  for (let i = 1; i <= frames; i++) {
    state = tracker.update(typeof f === 'function' ? f(i) : f, 1 / 60, start + (i * 1000) / 60)
    if (state.beat) beats++
    if (state.drop) drops++
  }
  return { state, beats, drops, end: start + (frames * 1000) / 60 }
}

describe('REQ-UI-013: mood rules', () => {
  it('measures loudness, bands and brightness', () => {
    const bassy = featuresOf(spectrum([[40, 240, 230]]), SAMPLE_RATE)
    const airy = featuresOf(spectrum([[3000, 10000, 200]]), SAMPLE_RATE)
    expect(bassy.bass).toBeGreaterThan(0.8)
    expect(bassy.treble).toBe(0)
    expect(airy.brightness).toBeGreaterThan(bassy.brightness)
    expect(featuresOf(new Uint8Array(BINS), SAMPLE_RATE).energy).toBe(0)
  })

  it('picks the mood from loudness × brightness', () => {
    expect(moodOf(LOUD - 0.1, BRIGHT - 0.1)).toBe('calm')
    expect(moodOf(LOUD - 0.1, BRIGHT + 0.1)).toBe('dreamy')
    expect(moodOf(LOUD + 0.1, BRIGHT + 0.1)).toBe('energetic')
    expect(moodOf(LOUD + 0.1, BRIGHT - 0.1)).toBe('intense')
  })

  it('changes mood gradually, over a few seconds', () => {
    const tracker = new MoodTracker()
    run(tracker, features({ energy: 0.1, brightness: 0.2 }), 10)
    const loud = features({ energy: 0.8, brightness: 0.2, bass: 0.3 })
    expect(run(tracker, loud, 0.5).state.weights.intense).toBeLessThan(0.5)
    expect(run(tracker, loud, 8).state.weights.intense).toBeGreaterThan(0.9)
  })

  it('reacts to beats at once, but never more than 3 times a second', () => {
    const tracker = new MoodTracker()
    // A kick every 8 frames (7.5 a second): bass jumps from 0.1 to 0.9.
    const kicks = (frame: number) => features({ energy: 0.5, bass: frame % 8 === 0 ? 0.9 : 0.1 })
    const { beats } = run(tracker, kicks, 4)
    expect(beats).toBeGreaterThan(4)
    expect(beats).toBeLessThanOrEqual(Math.ceil(4000 / MIN_BEAT_GAP))
    expect(beats / 4).toBeLessThanOrEqual(3)
  })

  it('sees a drop when it gets loud after a quieter part, once', () => {
    const tracker = new MoodTracker()
    const quiet = run(tracker, features({ energy: 0.1, brightness: 0.5 }), 5)
    const loud = run(tracker, features({ energy: 0.9, brightness: 0.5 }), 3, quiet.end)
    expect(loud.drops).toBe(1)
    expect(run(tracker, features({ energy: 0.9, brightness: 0.5 }), 3, loud.end).drops).toBe(0)
  })
})
