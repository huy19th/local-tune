import type { Effect } from './effects'
import { dbToGain, EQ_BANDS, type EqSettings } from './equalizer'

/**
 * The Web Audio nodes that change the sound, between the audio element and the visualizer's analyser:
 * preamp → 10 band filters (REQ-AUD-001) → the effect, mixed with the dry sound (REQ-AUD-002) → out.
 * Every sound is generated here (noise, reverb); nothing is downloaded.
 *
 * @requirement REQ-AUD-001
 * @requirement REQ-AUD-002
 * @see docs/srs/09-audio.md
 */

export interface SoundChain {
  readonly input: AudioNode
  readonly output: AudioNode
  setEq(settings: EqSettings): void
  setEffect(effect: Effect, amount: number): void
}

/** How quickly a gain or frequency moves to a new value (s): fast, but without a click. */
const SMOOTHING = 0.03

interface EffectUnit {
  input: AudioNode
  output: AudioNode
  /** The level of the untouched sound mixed in, for `amount` (0–1). */
  dry(amount: number): number
  setAmount(amount: number): void
  dispose(): void
}

/** A reverb impulse: decaying stereo noise. */
function impulseResponse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay
  }
  return buffer
}

/** Vinyl: a quiet hiss with sparse crackles, 4 s, looped. */
function vinylNoise(ctx: BaseAudioContext): AudioBuffer {
  const length = ctx.sampleRate * 4
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const hiss = (Math.random() * 2 - 1) * 0.08
    const crackle = Math.random() < 0.0004 ? (Math.random() * 2 - 1) * (0.5 + Math.random() * 0.5) : 0
    data[i] = hiss + crackle
  }
  return buffer
}

/** A soft-clipping curve, for a little tape saturation. */
function saturationCurve(drive: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1024)
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1
    curve[i] = Math.tanh(drive * x) / Math.tanh(drive)
  }
  return curve
}

function ramp(param: AudioParam, value: number, ctx: BaseAudioContext) {
  param.setTargetAtTime(value, ctx.currentTime, SMOOTHING)
}

function reverbUnit(ctx: BaseAudioContext, impulse: AudioBuffer): EffectUnit {
  const convolver = ctx.createConvolver()
  convolver.buffer = impulse
  const wet = ctx.createGain()
  convolver.connect(wet)
  return {
    input: convolver,
    output: wet,
    dry: (a) => 1 - 0.35 * a,
    setAmount: (a) => ramp(wet.gain, 0.9 * a, ctx),
    dispose: () => [convolver, wet].forEach((n) => n.disconnect()),
  }
}

function lofiUnit(ctx: BaseAudioContext, noise: AudioBuffer): EffectUnit {
  const highpass = ctx.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 220
  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.Q.value = 0.7
  const shaper = ctx.createWaveShaper()
  shaper.curve = saturationCurve(1.6)
  // Wow & flutter: a short delay whose length wobbles slowly.
  const wobble = ctx.createDelay(0.05)
  wobble.delayTime.value = 0.012
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.55
  const depth = ctx.createGain()
  lfo.connect(depth).connect(wobble.delayTime)
  const out = ctx.createGain()
  highpass.connect(lowpass).connect(shaper).connect(wobble).connect(out)

  const crackle = ctx.createBufferSource()
  crackle.buffer = noise
  crackle.loop = true
  const noiseFilter = ctx.createBiquadFilter()
  noiseFilter.type = 'bandpass'
  noiseFilter.frequency.value = 2500
  const noiseGain = ctx.createGain()
  crackle.connect(noiseFilter).connect(noiseGain).connect(out)
  lfo.start()
  crackle.start()

  return {
    input: highpass,
    output: out,
    dry: () => 0,
    setAmount: (a) => {
      ramp(lowpass.frequency, 9000 - 6000 * a, ctx)
      ramp(depth.gain, 0.0004 + 0.0022 * a, ctx)
      ramp(noiseGain.gain, 0.15 + 0.45 * a, ctx)
    },
    dispose: () => {
      lfo.stop()
      crackle.stop()
      ;[highpass, lowpass, shaper, wobble, lfo, depth, out, crackle, noiseFilter, noiseGain].forEach((n) => n.disconnect())
    },
  }
}

function eightDUnit(ctx: BaseAudioContext): EffectUnit {
  const panner = ctx.createStereoPanner()
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.08 // one circle every 12.5 s
  const width = ctx.createGain()
  lfo.connect(width).connect(panner.pan)
  lfo.start()
  return {
    input: panner,
    output: panner,
    dry: () => 0,
    setAmount: (a) => ramp(width.gain, a, ctx),
    dispose: () => {
      lfo.stop()
      ;[panner, lfo, width].forEach((n) => n.disconnect())
    },
  }
}

/** Left minus right: what is in the center of the mix (usually the voice) cancels out. */
function karaokeUnit(ctx: BaseAudioContext): EffectUnit {
  const splitter = ctx.createChannelSplitter(2)
  const left = ctx.createGain()
  const right = ctx.createGain()
  right.gain.value = -1
  const sides = ctx.createGain()
  sides.channelCount = 1
  sides.channelCountMode = 'explicit'
  splitter.connect(left, 0)
  splitter.connect(right, 1)
  left.connect(sides)
  right.connect(sides)
  const wet = ctx.createGain()
  sides.connect(wet)
  return {
    input: splitter,
    output: wet,
    dry: (a) => 1 - a,
    setAmount: (a) => ramp(wet.gain, a, ctx),
    dispose: () => [splitter, left, right, sides, wet].forEach((n) => n.disconnect()),
  }
}

export function createSoundChain(ctx: BaseAudioContext): SoundChain {
  const preamp = ctx.createGain()
  const filters = EQ_BANDS.map((frequency, i) => {
    const filter = ctx.createBiquadFilter()
    filter.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking'
    filter.frequency.value = frequency
    filter.Q.value = 1.4
    filter.gain.value = 0
    return filter
  })
  const effectIn = ctx.createGain()
  const dry = ctx.createGain()
  const output = ctx.createGain()
  filters.reduce<AudioNode>((node, filter) => node.connect(filter), preamp).connect(effectIn)
  effectIn.connect(dry).connect(output)

  let impulse: AudioBuffer | undefined
  let noise: AudioBuffer | undefined
  let current: { effect: Effect; unit: EffectUnit | null } = { effect: 'off', unit: null }

  const unitFor = (effect: Effect): EffectUnit | null => {
    switch (effect) {
      case 'reverb':
      case 'slowed':
        return reverbUnit(ctx, (impulse ??= impulseResponse(ctx, 2.8, 3)))
      case 'lofi':
        return lofiUnit(ctx, (noise ??= vinylNoise(ctx)))
      case '8d':
        return eightDUnit(ctx)
      case 'karaoke':
        return karaokeUnit(ctx)
      default:
        return null // off, nightcore (speed only)
    }
  }

  return {
    input: preamp,
    output,
    setEq({ preamp: preampDb, gains }) {
      ramp(preamp.gain, dbToGain(preampDb), ctx)
      filters.forEach((filter, i) => ramp(filter.gain, gains[i] ?? 0, ctx))
    },
    setEffect(effect, amount) {
      const a = Math.max(0, Math.min(100, amount)) / 100
      if (effect !== current.effect) {
        if (current.unit) {
          effectIn.disconnect(current.unit.input)
          current.unit.dispose()
        }
        const unit = unitFor(effect)
        if (unit) {
          effectIn.connect(unit.input)
          unit.output.connect(output)
        }
        current = { effect, unit }
      }
      current.unit?.setAmount(a)
      ramp(dry.gain, current.unit ? current.unit.dry(a) : 1, ctx)
    },
  }
}
