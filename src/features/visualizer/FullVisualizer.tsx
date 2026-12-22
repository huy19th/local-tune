import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePreference } from '../../app/preferences'
import { Cover } from '../../ui/Cover'
import { ChoiceGroup, type Choice } from '../../ui/OptionControls'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { audioElement, usePlayer } from '../player/player'
import { connectAnalyser, graphFor, type AudioGraphDeps } from './audioGraph'
import { featuresOf, MoodTracker } from './mood'
import { MoodScene } from './moodScene'
import { drawBars, drawIdle, drawWave, REDUCED_MOTION_QUERY, VISUALIZER_STYLE, type VisualizerStyle } from './visualizerModes'
import './visualizer.css'

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const usePageVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState !== 'hidden')

/** Matches the canvas's pixel size to its CSS size; returns the size and the device pixel ratio. */
function fit(canvas: HTMLCanvasElement) {
  const ratio = window.devicePixelRatio || 1
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  return { width, height, ratio }
}

const STYLES: readonly Choice<VisualizerStyle>[] = [
  { value: 'bars', label: 'Bars' },
  { value: 'wave', label: 'Wave' },
  { value: 'mood', label: 'Mood' },
]

export interface FullVisualizerProps {
  coverId?: string
  audio?: HTMLMediaElement
  graphDeps?: AudioGraphDeps
}

/**
 * The Visualizer view of the full-screen player: a large animation drawn from the playing sound — bars or a wave in
 * the accent color (the canvas's CSS `color`), or the Mood scene (REQ-UI-013) — with the choice of style under it,
 * remembered on this device. The audio graph is built when this view is first shown (opening it is a click), or on
 * the next Play; once built it stays connected. It animates only while a song plays and the page is visible; paused,
 * Bars and Mood show nothing and Wave a flat line. With reduced motion it shows the cover instead.
 *
 * @requirement REQ-UI-009
 * @requirement REQ-UI-013
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
export function FullVisualizer({ coverId, audio = audioElement, graphDeps }: FullVisualizerProps) {
  const [style, setStyle] = usePreference(VISUALIZER_STYLE)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const playing = usePlayer((s) => s.status === 'playing')
  const pageVisible = usePageVisible()
  const [graph, setGraph] = useState(() => graphFor(audio))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scene = useRef(new MoodScene())
  const tracker = useRef(new MoodTracker())

  // Route the sound through the analyser now, and again on Play in case the browser didn't start it.
  useEffect(() => {
    if (reducedMotion) return
    let cancelled = false
    const connect = () => {
      void connectAnalyser(audio, graphDeps).then((g) => {
        if (!cancelled && g) setGraph(g)
      })
    }
    connect()
    audio.addEventListener('play', connect)
    return () => {
      cancelled = true
      audio.removeEventListener('play', connect)
    }
  }, [reducedMotion, audio, graphDeps])

  const animating = !reducedMotion && playing && pageVisible && graph !== undefined

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const color = () => getComputedStyle(canvas).color
    if (!animating || !graph) {
      const { width, height, ratio } = fit(canvas)
      scene.current.reset()
      drawIdle(ctx, style, width, height, color(), 3 * ratio)
      canvas.dataset.state = 'idle'
      return
    }
    const { analyser, context } = graph
    const data = new Uint8Array(style === 'wave' ? analyser.fftSize : analyser.frequencyBinCount)
    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      const { width, height, ratio } = fit(canvas)
      if (style === 'bars') {
        analyser.getByteFrequencyData(data)
        drawBars(ctx, data, width, height, color())
      } else if (style === 'wave') {
        analyser.getByteTimeDomainData(data)
        drawWave(ctx, data, width, height, color(), 3 * ratio)
      } else {
        const dt = Math.max(0, (now - last) / 1000)
        last = now
        analyser.getByteFrequencyData(data)
        const state = tracker.current.update(featuresOf(data, context.sampleRate), dt, now)
        canvas.dataset.mood = Object.entries(state.weights).sort((a, b) => b[1] - a[1])[0]![0]
        scene.current.draw(ctx as CanvasRenderingContext2D, width, height, state, dt, 0)
      }
      frame = requestAnimationFrame(draw)
    }
    canvas.dataset.state = 'drawing'
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [animating, graph, style])

  return (
    <div className="full-visualizer">
      {reducedMotion ? (
        <div className="full-visualizer-still">
          <Cover coverId={coverId} size={320} />
        </div>
      ) : (
        <canvas ref={canvasRef} className="full-visualizer-canvas" data-testid="visualizer" data-style={style} aria-hidden="true" />
      )}
      <ChoiceGroup
        label="Visualizer style"
        hint={reducedMotion ? 'Off because your system is set to reduce motion.' : undefined}
        choices={STYLES}
        value={style}
        onChange={setStyle}
        disabled={reducedMotion}
      />
    </div>
  )
}
