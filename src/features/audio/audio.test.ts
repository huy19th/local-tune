import { describe, expect, it, vi } from 'vitest'
import { effectNeedsGraph, effectSpeed, EFFECT_AMOUNT } from './effects'
import { dbToGain, effectiveEq, EQ_BANDS, EQ_PRESETS, EQ_SETTINGS, FLAT, parseEq, presetNameOf, serializeEq } from './equalizer'
import { createSoundChain } from './soundChain'

describe('REQ-AUD-001: equalizer settings', () => {
  it('has 10 bands from 31 Hz to 16 kHz and the listed presets', () => {
    expect(EQ_BANDS).toEqual([31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000])
    expect(EQ_PRESETS.map((p) => p.name)).toEqual([
      'Flat', 'Bass boost', 'Treble boost', 'Vocal', 'Rock', 'Pop', 'Jazz', 'Classical', 'Electronic',
    ])
  })

  it('keeps every preset within ±12 dB, with the preamp low enough not to clip', () => {
    for (const { settings } of EQ_PRESETS) {
      expect(settings.gains).toHaveLength(10)
      expect(Math.max(...settings.gains) + settings.preamp).toBeLessThanOrEqual(0)
      expect(parseEq(serializeEq(settings))).toEqual(settings)
    }
  })

  it('names the preset the sliders match, else "Custom"', () => {
    expect(presetNameOf(FLAT)).toBe('Flat')
    expect(presetNameOf(EQ_PRESETS[4]!.settings)).toBe('Rock')
    expect(presetNameOf({ ...FLAT, gains: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] })).toBe('Custom')
  })

  it('stores whole dB values and rejects anything else', () => {
    expect(serializeEq({ preamp: -3.4, gains: [20, -20, 0, 0, 0, 0, 0, 0, 0, 0.6] })).toBe('-3,12,-12,0,0,0,0,0,0,0,1')
    expect(EQ_SETTINGS.parse('0,0,0')).toBeUndefined()
    expect(EQ_SETTINGS.parse('0,13,0,0,0,0,0,0,0,0,0')).toBeUndefined()
    expect(EQ_SETTINGS.parse(serializeEq(FLAT))).toBe(serializeEq(FLAT))
  })

  it('is flat when off', () => {
    expect(effectiveEq(false, EQ_PRESETS[1]!.settings)).toBe(FLAT)
    expect(dbToGain(0)).toBe(1)
    expect(dbToGain(-6)).toBeCloseTo(0.501, 3)
  })
})

describe('REQ-AUD-002: sound effects', () => {
  it('slows down or speeds up with the amount, and leaves the speed alone otherwise', () => {
    expect(effectSpeed('slowed', 100)).toBe(0.8)
    expect(effectSpeed('slowed', 50)).toBe(0.9)
    expect(effectSpeed('nightcore', 100)).toBe(1.25)
    expect(effectSpeed('nightcore', 0)).toBe(1)
    expect(effectSpeed('reverb', 100)).toBeNull()
    expect(effectSpeed('off', 100)).toBeNull()
  })

  it('needs Web Audio for every effect but Nightcore', () => {
    expect(effectNeedsGraph('off')).toBe(false)
    expect(effectNeedsGraph('nightcore')).toBe(false)
    expect(effectNeedsGraph('lofi')).toBe(true)
  })

  it('stores the amount as a whole percentage', () => {
    expect(EFFECT_AMOUNT.parse('40')).toBe(40)
    expect(EFFECT_AMOUNT.parse('101')).toBeUndefined()
    expect(EFFECT_AMOUNT.parse('')).toBeUndefined()
  })
})

/** A fake BaseAudioContext recording connections and parameter values. */
function fakeContext() {
  const connections: string[] = []
  let count = 0
  const param = (value = 0) => ({ value, setTargetAtTime: vi.fn(function (this: { value: number }, v: number) { this.value = v }) })
  const node = (kind: string, extra: object = {}) => {
    const name = `${kind}${++count}`
    const n = {
      name,
      connect: vi.fn((to: { name: string }) => {
        connections.push(`${name}→${to.name}`)
        return to
      }),
      disconnect: vi.fn((to?: { name: string }) => {
        const prefix = `${name}→${to ? to.name : ''}`
        for (let i = connections.length - 1; i >= 0; i--) if (connections[i]!.startsWith(prefix)) connections.splice(i, 1)
      }),
      ...extra,
    }
    return n
  }
  const ctx = {
    sampleRate: 100,
    currentTime: 0,
    createGain: () => node('gain', { gain: param(1) }),
    createBiquadFilter: () => node('filter', { type: '', frequency: param(), Q: param(), gain: param() }),
    createConvolver: () => node('convolver', { buffer: null }),
    createWaveShaper: () => node('shaper', { curve: null }),
    createDelay: () => node('delay', { delayTime: param() }),
    createOscillator: () => node('osc', { frequency: param(), start: vi.fn(), stop: vi.fn() }),
    createBufferSource: () => node('noise', { buffer: null, loop: false, start: vi.fn(), stop: vi.fn() }),
    createStereoPanner: () => node('panner', { pan: param() }),
    createChannelSplitter: () => node('splitter'),
    createBuffer: (channels: number, length: number) => ({ getChannelData: () => new Float32Array(length), numberOfChannels: channels }),
  }
  return { ctx: ctx as unknown as BaseAudioContext, connections }
}

describe('REQ-AUD-001, REQ-AUD-002: the sound chain', () => {
  it('runs preamp → 10 filters → effect mix, and applies the equalizer gains', () => {
    const { ctx, connections } = fakeContext()
    const chain = createSoundChain(ctx)
    expect(connections).toHaveLength(13) // preamp→f1…f10→effectIn→dry→output
    chain.setEq({ preamp: -6, gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] })
    expect((chain.input as unknown as { gain: { value: number } }).gain.value).toBeCloseTo(0.501, 3)
  })

  it('swaps effects without leaving the old one connected', () => {
    const { ctx, connections } = fakeContext()
    const chain = createSoundChain(ctx)
    const base = connections.length
    chain.setEffect('reverb', 50)
    expect(connections.length).toBeGreaterThan(base)
    chain.setEffect('karaoke', 50)
    expect(connections.some((c) => c.startsWith('convolver'))).toBe(false)
    chain.setEffect('lofi', 50)
    chain.setEffect('8d', 50)
    chain.setEffect('off', 50)
    expect(connections).toHaveLength(base)
  })
})

describe('REQ-AUD-003: the Sound button', () => {
  it('says what is on', async () => {
    const { soundSummary, EFFECT_AMOUNT_HINTS, EFFECTS } = await import('./effects')
    expect(soundSummary(false, 'Rock', 'off')).toBe('Sound: off')
    expect(soundSummary(true, 'Rock', 'off')).toBe('Sound: Rock')
    expect(soundSummary(true, 'Custom', 'reverb')).toBe('Sound: Custom, Reverb')
    expect(soundSummary(false, 'Flat', '8d')).toBe('Sound: 8D')
    for (const effect of EFFECTS) if (effect !== 'off') expect(EFFECT_AMOUNT_HINTS[effect]).toMatch(/^Amount: /)
  })
})
