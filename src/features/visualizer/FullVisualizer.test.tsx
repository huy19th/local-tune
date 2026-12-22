import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writePreference } from '../../app/preferences'
import { playerStore } from '../player/player'
import type { AudioGraphDeps } from './audioGraph'
import { FullVisualizer } from './FullVisualizer'
import { drawBars, drawIdle, drawWave, REDUCED_MOTION_QUERY, VISUALIZER_STYLE, type Canvas2D } from './visualizerModes'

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

/** Shows the Visualizer view for a new audio element and starts a song. */
async function renderPlaying(deps: AudioGraphDeps) {
  const audio = document.createElement('audio')
  render(<FullVisualizer audio={audio} graphDeps={deps} />)
  await flush()
  setStatus('playing')
  act(() => void audio.dispatchEvent(new Event('play')))
  await flush()
  return audio
}

describe('REQ-UI-026: the Visualizer view of the full-screen player (REQ-UI-009, REQ-UI-013)', () => {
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

  it('routes the sound through the analyser as soon as it is shown, and stays still while paused', async () => {
    const { deps } = fakeGraphDeps()
    const audio = document.createElement('audio')
    render(<FullVisualizer audio={audio} graphDeps={deps} />)
    await flush()
    expect(deps.createContext).toHaveBeenCalledTimes(1)
    expect(canvas()).toHaveAttribute('data-state', 'idle')
    expect(frames.size).toBe(0)
  })

  it('animates Bars (the default) from the analyser while playing, and stops when paused', async () => {
    const { deps, analyser } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(canvas()).toHaveAttribute('data-style', 'bars')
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
    writePreference(VISUALIZER_STYLE, 'wave')
    const { deps, analyser } = fakeGraphDeps()
    await renderPlaying(deps)
    runFrames()
    expect(analyser.getByteTimeDomainData).toHaveBeenCalledTimes(1)
    setVisibility('hidden')
    expect(frames.size).toBe(0)
    setVisibility('visible')
    expect(frames.size).toBe(1)
  })

  it('the style is chosen under the animation and remembered', async () => {
    const { deps } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(screen.getByRole('radio', { name: 'Bars' })).toBeChecked()
    fireEvent.click(screen.getByText('Wave'))
    expect(canvas()).toHaveAttribute('data-style', 'wave')
    expect(localStorage.getItem('local-tune:visualizer-style')).toBe('wave')
  })

  it('keeps the audio graph when the view goes away', async () => {
    const { deps, context } = fakeGraphDeps()
    const { unmount } = render(<FullVisualizer audio={document.createElement('audio')} graphDeps={deps} />)
    await flush()
    unmount()
    expect(context.close).not.toHaveBeenCalled()
  })

  it('shows the cover instead, with the style choice disabled, when the user prefers reduced motion', async () => {
    mockMedia([REDUCED_MOTION_QUERY])
    const { deps } = fakeGraphDeps()
    await renderPlaying(deps)
    expect(canvas()).not.toBeInTheDocument()
    expect(deps.createContext).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
    expect(screen.getByRole('radio', { name: 'Bars' })).toBeDisabled()
    expect(screen.getByRole('radiogroup', { name: 'Visualizer style' })).toHaveAttribute(
      'title',
      'Off because your system is set to reduce motion.',
    )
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
