import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePreference } from '../../app/preferences'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { audioElement, usePlayer } from '../player/player'
import { connectAnalyser, graphFor, type AudioGraphDeps } from './audioGraph'
import { drawBars, drawIdle, drawWave, REDUCED_MOTION_QUERY, VISUALIZER, VISUALIZER_HIDDEN_QUERY } from './visualizerModes'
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

export interface VisualizerProps {
  audio?: HTMLMediaElement
  graphDeps?: AudioGraphDeps
}

/**
 * The visualizer in the player bar: bars or a wave drawn from the playing sound, in the accent color (the canvas's
 * CSS `color`). It animates only while a song plays and the page is visible; paused, it shows nothing (bars) or a
 * flat line (wave). Not shown when off, when the user prefers reduced motion, or in narrow windows.
 *
 * @requirement REQ-UI-009
 * @see docs/srs/07-ui.md
 */
export function Visualizer({ audio = audioElement, graphDeps }: VisualizerProps) {
  const [mode] = usePreference(VISUALIZER)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const narrow = useMediaQuery(VISUALIZER_HIDDEN_QUERY)
  const playing = usePlayer((s) => s.status === 'playing')
  const pageVisible = usePageVisible()
  const [graph, setGraph] = useState(() => graphFor(audio))
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const enabled = mode !== 'off' && !reducedMotion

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

  // Mood (REQ-UI-013) draws its own strip instead.
  const shown = enabled && !narrow && mode !== 'mood'
  const animating = shown && playing && pageVisible && graph !== undefined

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || mode === 'off') return
    const color = () => getComputedStyle(canvas).color
    if (!animating || !graph) {
      const { width, height, ratio } = fit(canvas)
      drawIdle(ctx, mode, width, height, color(), 2 * ratio)
      canvas.dataset.state = 'idle'
      return
    }
    const { analyser } = graph
    const data = new Uint8Array(mode === 'bars' ? analyser.frequencyBinCount : analyser.fftSize)
    let frame = 0
    const draw = () => {
      const { width, height, ratio } = fit(canvas)
      if (mode === 'bars') {
        analyser.getByteFrequencyData(data)
        drawBars(ctx, data, width, height, color())
      } else {
        analyser.getByteTimeDomainData(data)
        drawWave(ctx, data, width, height, color(), 2 * ratio)
      }
      frame = requestAnimationFrame(draw)
    }
    canvas.dataset.state = 'drawing'
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [animating, graph, mode])

  if (!shown) return null
  return <canvas ref={canvasRef} className="visualizer" data-testid="visualizer" data-mode={mode} aria-hidden="true" />
}
