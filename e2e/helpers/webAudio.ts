import type { Page } from '@playwright/test'

/** Every AudioContext, AnalyserNode and BiquadFilterNode the app creates, kept on `window.__audio`. */
export interface AudioLog {
  contexts: AudioContext[]
  analysers: AnalyserNode[]
  filters: BiquadFilterNode[]
}

export async function recordWebAudio(page: Page) {
  await page.addInitScript(() => {
    const log: AudioLog = { contexts: [], analysers: [], filters: [] }
    ;(window as unknown as { __audio: AudioLog }).__audio = log
    const Original = window.AudioContext
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options)
        log.contexts.push(this)
      }
    }
    const { createAnalyser, createBiquadFilter } = Original.prototype
    Original.prototype.createAnalyser = function () {
      const analyser = createAnalyser.call(this)
      log.analysers.push(analyser)
      return analyser
    }
    Original.prototype.createBiquadFilter = function () {
      const filter = createBiquadFilter.call(this)
      log.filters.push(filter)
      return filter
    }
  })
}

export const contextCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio.contexts.length)

/** The equalizer's filters (the first 10 created) as type, frequency and gain. */
export const eqFilters = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __audio: AudioLog }).__audio.filters
      .slice(0, 10)
      .map((f) => ({ type: f.type, frequency: f.frequency.value, gain: Math.round(f.gain.value * 10) / 10 })),
  )

/** Loudness of what the analyser hears: the highest sample over the next 400 ms (0–1). */
export const loudness = (page: Page) =>
  page.evaluate(async () => {
    const analyser = (window as unknown as { __audio: AudioLog }).__audio.analysers[0]!
    const data = new Float32Array(analyser.fftSize)
    let peak = 0
    for (let i = 0; i < 10; i++) {
      analyser.getFloatTimeDomainData(data)
      for (const v of data) peak = Math.max(peak, Math.abs(v))
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    return peak
  })
