import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePreference } from '../../app/preferences'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { audioElement, usePlayer } from '../player/player'
import { connectAnalyser, graphFor, type AudioGraphDeps } from './audioGraph'
import { featuresOf, MoodTracker } from './mood'
import { MoodScene } from './moodScene'
import { REDUCED_MOTION_QUERY, VISUALIZER } from './visualizerModes'
import './visualizer.css'

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const usePageVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState !== 'hidden')

/**
 * The Mood visualizer: a strip along the bottom of the window, full width and 3 × the player bar's height, drawn
 * over the player bar. It never takes a click, tap, hover or scroll (`pointer-events: none`), and is hidden from
 * assistive technology. It animates only while a song plays and the page is visible; off with reduced motion.
 *
 * @requirement REQ-UI-013
 * @see docs/srs/07-ui.md
 */
export function MoodVisualizer({ audio = audioElement, graphDeps }: { audio?: HTMLMediaElement; graphDeps?: AudioGraphDeps }) {
  const [mode] = usePreference(VISUALIZER)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const playing = usePlayer((s) => s.status === 'playing')
  const pageVisible = usePageVisible()
  const [graph, setGraph] = useState(() => graphFor(audio))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const enabled = mode === 'mood' && !reducedMotion

  // Route the sound through the analyser on Play (a user gesture), or now if a song is already playing.
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const connect = () => {
      void connectAnalyser(audio, graphDeps).then((g) => {
        if (!cancelled && g) setGraph(g)
      })
    }
    if (!audio.paused) connect()
    audio.addEventListener('play', connect)
    return () => {
      cancelled = true
      audio.removeEventListener('play', connect)
    }
  }, [enabled, audio, graphDeps])

  const animating = enabled && playing && pageVisible && graph !== undefined
  const scene = useRef(new MoodScene())
  const tracker = useRef(new MoodTracker())

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (!animating || !graph) {
      scene.current.reset()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      canvas.dataset.state = 'idle'
      return
    }
    const { analyser, context } = graph
    const freq = new Uint8Array(analyser.frequencyBinCount)
    const playerBar = document.querySelector<HTMLElement>('.player-bar')
    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      const ratio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      const dt = Math.max(0, (now - last) / 1000)
      last = now
      analyser.getByteFrequencyData(freq)
      const state = tracker.current.update(featuresOf(freq, context.sampleRate), dt, now)
      canvas.dataset.mood = Object.entries(state.weights).sort((a, b) => b[1] - a[1])[0]![0]
      scene.current.draw(ctx, width, height, state, dt, (playerBar?.offsetHeight ?? 0) * ratio)
      frame = requestAnimationFrame(draw)
    }
    canvas.dataset.state = 'drawing'
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [animating, graph])

  if (!enabled) return null
  return <canvas ref={canvasRef} className="mood-visualizer" data-testid="mood-visualizer" aria-hidden="true" />
}
