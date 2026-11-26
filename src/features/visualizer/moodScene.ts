import type { Mood, MoodState } from './mood'

/**
 * The Mood visualizer's four scenes, drawn on one canvas and blended by the mood weights:
 * - calm: deep blue fog drifting slowly;
 * - dreamy: pastel glowing dots floating up;
 * - energetic: warm-colored waves pulsing with the beat;
 * - intense: red/orange embers rising fast, bursting on beats.
 * The strip fades out toward the top, and stays translucent over the player bar so its controls stay readable.
 *
 * @requirement REQ-UI-013
 * @see docs/srs/07-ui.md
 */

interface Particle {
  mood: Mood
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  hue: number
}

const MAX_PARTICLES = 220
/** How opaque the scene is over the player bar (the bottom `controlsHeight` pixels). */
const OVER_CONTROLS = 0.45

const rand = (min: number, max: number) => min + Math.random() * (max - min)

export class MoodScene {
  private particles: Particle[] = []
  private time = 0
  private pulse = 0
  private flash = 0

  /** Clears everything, e.g. when paused. */
  reset() {
    this.particles = []
    this.pulse = 0
    this.flash = 0
  }

  private spawn(mood: Mood, width: number, height: number, burst = false) {
    if (this.particles.length >= MAX_PARTICLES) return
    if (mood === 'dreamy') {
      this.particles.push({
        mood, x: rand(0, width), y: height + 10, vx: rand(-8, 8), vy: rand(-28, -12), size: rand(2, 5) * devicePixelRatio,
        life: 0, maxLife: rand(5, 9), hue: rand(190, 330),
      })
    } else if (mood === 'intense') {
      this.particles.push({
        mood, x: rand(0, width), y: height + 4, vx: rand(-25, 25), vy: burst ? rand(-260, -140) : rand(-150, -70),
        size: rand(1.2, 3) * devicePixelRatio, life: 0, maxLife: rand(1.2, 2.6), hue: rand(5, 40),
      })
    }
  }

  /** Draws one frame, `dt` seconds after the last. `controlsHeight`: height of the player bar under the strip (px). */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, state: MoodState, dt: number, controlsHeight: number) {
    this.time += dt
    const w = state.weights
    const energy = state.energy
    if (state.beat) this.pulse = 1
    if (state.drop) this.flash = 1
    this.pulse = Math.max(0, this.pulse - dt * 3)
    this.flash = Math.max(0, this.flash - dt * 1.2)

    // Spawn: a steady stream per mood, more with loudness; a burst of embers on beats and drops.
    const dreamyRate = w.dreamy * (6 + 20 * energy)
    const emberRate = w.intense * (25 + 90 * energy)
    for (let i = 0; i < Math.floor(dreamyRate * dt + Math.random()); i++) this.spawn('dreamy', width, height)
    for (let i = 0; i < Math.floor(emberRate * dt + Math.random()); i++) this.spawn('intense', width, height)
    if ((state.beat || state.drop) && w.intense > 0.2) {
      for (let i = 0; i < (state.drop ? 40 : 12) * w.intense; i++) this.spawn('intense', width, height, true)
    }

    ctx.save()
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'

    // calm: slow deep-blue fog banks.
    if (w.calm > 0.01) {
      for (let i = 0; i < 4; i++) {
        const x = ((this.time * (8 + i * 4) + i * width * 0.3) % (width * 1.6)) - width * 0.3
        const radius = height * (0.9 + 0.2 * Math.sin(this.time * 0.3 + i))
        const g = ctx.createRadialGradient(x, height, 0, x, height, radius)
        g.addColorStop(0, `hsla(${220 + i * 8}, 70%, 35%, ${0.55 * w.calm})`)
        g.addColorStop(1, 'hsla(225, 70%, 30%, 0)')
        ctx.fillStyle = g
        ctx.fillRect(x - radius, 0, radius * 2, height)
      }
    }

    // energetic: layered warm sine waves; the beat lifts them.
    if (w.energetic > 0.01) {
      for (let layer = 0; layer < 3; layer++) {
        const amplitude = height * (0.08 + 0.25 * state.bass + 0.15 * this.pulse) * (1 - layer * 0.25)
        const base = height * (0.55 + layer * 0.12)
        ctx.beginPath()
        ctx.moveTo(0, height)
        for (let x = 0; x <= width; x += 8) {
          const y = base - amplitude * Math.sin(x / (90 + layer * 40) + this.time * (2 + layer))
          ctx.lineTo(x, y)
        }
        ctx.lineTo(width, height)
        ctx.closePath()
        ctx.fillStyle = `hsla(${25 + layer * 15}, 95%, ${55 + layer * 5}%, ${(0.28 - layer * 0.06) * w.energetic})`
        ctx.fill()
      }
    }

    // intense: a red glow along the bottom that swells on beats.
    if (w.intense > 0.01) {
      const g = ctx.createLinearGradient(0, height, 0, height * 0.3)
      g.addColorStop(0, `hsla(5, 90%, 45%, ${(0.35 + 0.25 * this.pulse) * w.intense})`)
      g.addColorStop(1, 'hsla(280, 80%, 30%, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, width, height)
    }

    // Particles: pastel dots and embers.
    ctx.globalCompositeOperation = 'lighter'
    const kept: Particle[] = []
    for (const p of this.particles) {
      p.life += dt
      if (p.life >= p.maxLife || p.y < -10) continue
      p.x += p.vx * dt + (p.mood === 'dreamy' ? Math.sin(this.time + p.hue) * 6 * dt : 0)
      p.y += p.vy * dt
      const fade = Math.sin((p.life / p.maxLife) * Math.PI)
      const weight = p.mood === 'dreamy' ? w.dreamy : w.intense
      if (weight > 0.01) {
        ctx.fillStyle =
          p.mood === 'dreamy' ? `hsla(${p.hue}, 80%, 80%, ${0.7 * fade * weight})` : `hsla(${p.hue}, 100%, 60%, ${0.9 * fade * weight})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * (p.mood === 'dreamy' ? 1 + 0.4 * this.pulse : 1), 0, Math.PI * 2)
        ctx.fill()
      }
      kept.push(p)
    }
    this.particles = kept

    // A drop: one soft warm wash that fades over about a second (never a strobe).
    if (this.flash > 0) {
      ctx.fillStyle = `hsla(35, 100%, 70%, ${0.25 * this.flash})`
      ctx.fillRect(0, 0, width, height)
    }

    // Fade out toward the top, and stay translucent over the player bar.
    ctx.globalCompositeOperation = 'destination-in'
    const mask = ctx.createLinearGradient(0, 0, 0, height)
    const controlsTop = Math.max(0, Math.min(1, 1 - controlsHeight / height))
    mask.addColorStop(0, 'rgba(0,0,0,0)')
    mask.addColorStop(Math.max(0, controlsTop - 0.25), 'rgba(0,0,0,0.85)')
    mask.addColorStop(controlsTop, `rgba(0,0,0,${OVER_CONTROLS})`)
    mask.addColorStop(1, `rgba(0,0,0,${OVER_CONTROLS})`)
    ctx.fillStyle = mask
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}
