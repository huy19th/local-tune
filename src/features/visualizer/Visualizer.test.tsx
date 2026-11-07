import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writePreference } from '../../app/preferences'
import { playerStore } from '../player/player'
import type { AudioGraphDeps } from './audioGraph'
import { Visualizer } from './Visualizer'
import { drawBars, drawIdle, drawWave, REDUCED_MOTION_QUERY, VISUALIZER, VISUALIZER_HIDDEN_QUERY, type Canvas2D } from './visualizerModes'

function fakeCanvas2D() {
  return { clearRect: vi.fn(), fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), fillStyle: '', strokeStyle: '', lineWidth: 1 }
}

function fakeGraphDeps() {
  const analyser = { fftSize: 8, frequencyBinCount: 4, getByteFrequencyData: vi.fn(), getByteTimeDomainData: vi.fn(), connect: vi.fn() }
  const context = {
    state: 'running',
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createMediaElementSource: vi.fn(() => ({ connect: vi.fn() })),
    createAnalyser: vi.fn(() => analyser),
  }
  const deps: AudioGraphDeps = { createContext: vi.fn(() => context as unknown as AudioContext), hasUserActivation: () => true }
  return { deps, analyser, context }
}

function mockMedia(matching: string[]) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: matching.includes(query),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
}

let ctx2d: ReturnType<typeof fakeCanvas2D>
let frames: Map<number, FrameRequestCallback>
let nextFrame: number

/** Runs the pending animation frame callbacks once. */
const runFrames = () =>
  act(() => {
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach((cb) => cb(0))
  })

const setStatus = (status: 'playing' | 'paused') => act(() => playerStore.setState({ status }))
const flush = () => act(async () => {})
const canvas = () => screen.queryByTestId('visualizer')

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

/** Renders the visualizer for a new audio element and starts a song (the `play` event routes the sound). */
async function renderPlaying(deps: AudioGraphDeps) {
  const audio = document.createElement('audio')
  render(<Visualizer audio={audio} graphDeps={deps} />)
  setStatus('playing')
  act(() => void audio.dispatchEvent(new Event('play')))
  await flush()
  return audio
}

describe('REQ-UI-009: visualizer', () => {
  beforeEach(() => {
    mockMedia([])
    ctx2d = fakeCanvas2D()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx2d as unknown as CanvasRenderingContext2D)
    frames = new Map()
    nextFrame = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++nextFrame, cb)
      return nextFrame
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  })
  afterEach(() => {
    localStorage.clear()
    delete (window as Partial<Window>).matchMedia
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    setVisibility('visible')
    act(() => playerStore.setState({ status: 'idle' }))
  })

  it('shows nothing and builds no audio graph when off (the default)', async () => {
    const { deps } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(canvas()).not.toBeInTheDocument()
    expect(deps.createContext).not.toHaveBeenCalled()
  })

  it('waits for Play before routing the sound, and stays still while paused', async () => {
    writePreference(VISUALIZER, 'bars')
    const { deps } = fakeGraphDeps()
    const audio = document.createElement('audio')
    render(<Visualizer audio={audio} graphDeps={deps} />)
    expect(canvas()).toHaveAttribute('data-state', 'idle')
    expect(deps.createContext).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it('animates from the analyser while playing, and stops when paused', async () => {
    writePreference(VISUALIZER, 'bars')
    const { deps, analyser } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(canvas()).toHaveAttribute('data-state', 'drawing')
    runFrames()
    expect(analyser.getByteFrequencyData).toHaveBeenCalledTimes(1)
    expect(ctx2d.fillRect).toHaveBeenCalled()
    expect(frames.size).toBe(1) // the next frame is booked

    setStatus('paused')
    expect(frames.size).toBe(0)
    expect(canvas()).toHaveAttribute('data-state', 'idle')

    setStatus('playing')
    expect(frames.size).toBe(1)
  })

  it('stops while the tab is hidden', async () => {
    writePreference(VISUALIZER, 'wave')
    const { deps, analyser } = fakeGraphDeps()
    await renderPlaying(deps)
    runFrames()
    expect(analyser.getByteTimeDomainData).toHaveBeenCalledTimes(1)
    setVisibility('hidden')
    expect(frames.size).toBe(0)
    setVisibility('visible')
    expect(frames.size).toBe(1)
  })

  it('keeps the audio graph when turned off, and only stops drawing', async () => {
    writePreference(VISUALIZER, 'bars')
    const { deps, context } = fakeGraphDeps()
    await renderPlaying(deps)
    act(() => writePreference(VISUALIZER, 'off'))
    expect(canvas()).not.toBeInTheDocument()
    expect(frames.size).toBe(0)
    expect(context.close).not.toHaveBeenCalled()
  })

  it.each([
    ['the user prefers reduced motion', REDUCED_MOTION_QUERY],
    ['the window is narrow', VISUALIZER_HIDDEN_QUERY],
  ])('is not shown when %s', async (_, query) => {
    mockMedia([query])
    writePreference(VISUALIZER, 'bars')
    const { deps } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(canvas()).not.toBeInTheDocument()
    expect(frames.size).toBe(0)
  })
})

describe('REQ-UI-009: visualizer drawing', () => {
  const ctx = () => fakeCanvas2D() as unknown as Canvas2D & ReturnType<typeof fakeCanvas2D>

  it('draws one bar per group, scaled to the loudest bin', () => {
    const c = ctx()
    drawBars(c, new Uint8Array(64).fill(255), 120, 32, 'red')
    expect(c.fillStyle).toBe('red')
    expect(c.fillRect).toHaveBeenCalledTimes(24)
    for (const call of c.fillRect.mock.calls) expect(call[3]).toBe(32)
    const quiet = ctx()
    drawBars(quiet, new Uint8Array(64), 120, 32, 'red')
    for (const call of quiet.fillRect.mock.calls) expect(call[3]).toBe(1)
  })

  it('draws the waveform across the width', () => {
    const c = ctx()
    drawWave(c, new Uint8Array([128, 255, 0]), 100, 40, 'blue')
    expect(c.moveTo).toHaveBeenCalledWith(0, expect.closeTo(20, 0))
    expect(c.lineTo).toHaveBeenCalledWith(50, 0)
    expect(c.lineTo).toHaveBeenCalledWith(100, 40)
  })

  it('shows nothing for bars and a flat line for the wave while paused', () => {
    const bars = ctx()
    drawIdle(bars, 'bars', 100, 40, 'blue')
    expect(bars.stroke).not.toHaveBeenCalled()
    const wave = ctx()
    drawIdle(wave, 'wave', 100, 40, 'blue')
    expect(wave.moveTo).toHaveBeenCalledWith(0, 20)
    expect(wave.lineTo).toHaveBeenCalledWith(100, 20)
  })
})
