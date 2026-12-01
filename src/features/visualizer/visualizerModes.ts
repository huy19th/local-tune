import { choicePreference } from '../../app/preferences'

/**
 * The visualizer option and its drawing: frequency bars or a waveform, in one color.
 *
 * @requirement REQ-UI-009
 * @requirement REQ-UI-013
 * @see docs/srs/07-ui.md
 */

export const VISUALIZER_MODES = ['off', 'bars', 'wave', 'mood'] as const
export type VisualizerMode = (typeof VISUALIZER_MODES)[number]

export const VISUALIZER = choicePreference('visualizer', VISUALIZER_MODES, 'off')

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
/** Windows of 900px and less have no room for it: the player bar's controls need it (REQ-AUD-003 added one). */
export const VISUALIZER_HIDDEN_QUERY = '(max-width: 900px)'

/** The part of a 2D canvas context the drawing uses. */
export type Canvas2D = Pick<CanvasRenderingContext2D, 'clearRect' | 'fillRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke'> & {
  fillStyle: CanvasRenderingContext2D['fillStyle']
  strokeStyle: CanvasRenderingContext2D['strokeStyle']
  lineWidth: number
}

export const BAR_COUNT = 24

/**
 * Bars from the analyser's frequency data (0–255 per bin). Bins are grouped on a rising scale, so the bass doesn't
 * take up most of the bars; the top end of the spectrum, which music barely uses, is left out.
 */
export function drawBars(ctx: Canvas2D, data: Uint8Array, width: number, height: number, color: string) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = color
  const usable = Math.floor(data.length * 0.7)
  const gap = Math.max(1, Math.round(width / BAR_COUNT / 4))
  const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT
  for (let i = 0; i < BAR_COUNT; i++) {
    const from = Math.floor(usable * (i / BAR_COUNT) ** 2)
    const to = Math.max(from + 1, Math.floor(usable * ((i + 1) / BAR_COUNT) ** 2))
    let peak = 0
    for (let j = from; j < to; j++) peak = Math.max(peak, data[j] ?? 0)
    const barHeight = Math.max(1, (peak / 255) * height)
    ctx.fillRect(i * (barWidth + gap), height - barHeight, barWidth, barHeight)
  }
}

/** A waveform from the analyser's time-domain data (0–255, 128 is silence). */
export function drawWave(ctx: Canvas2D, data: Uint8Array, width: number, height: number, color: string, lineWidth = 2) {
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.beginPath()
  const step = width / Math.max(1, data.length - 1)
  for (let i = 0; i < data.length; i++) {
    const y = (1 - (data[i] ?? 128) / 255) * height
    if (i === 0) ctx.moveTo(0, y)
    else ctx.lineTo(i * step, y)
  }
  ctx.stroke()
}

/** What shows while paused: nothing for bars, a flat line for the wave. */
export function drawIdle(ctx: Canvas2D, mode: VisualizerMode, width: number, height: number, color: string, lineWidth = 2) {
  ctx.clearRect(0, 0, width, height)
  if (mode !== 'wave') return
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.beginPath()
  ctx.moveTo(0, height / 2)
  ctx.lineTo(width, height / 2)
  ctx.stroke()
}
