/**
 * The app's audio path: the player's audio element → `MediaElementAudioSourceNode` → the sound chain (equalizer
 * and effect, REQ-AUD-001, REQ-AUD-002) → `AnalyserNode` → speakers. The analyser only reads the sound and passes it
 * on unchanged, so the visualizer shows what is heard; volume, speed and pitch are applied by the element before it
 * (REQ-PLAY-001, REQ-PLAY-012).
 *
 * An element can be routed through Web Audio only once and never back, and from then on it is only heard while the
 * `AudioContext` runs. So the graph is built lazily, the first time the visualizer is wanted after a user gesture
 * (turning it on, or Play), only once the context is actually running, and it is kept — connected to the speakers —
 * for the rest of the page's life, whatever the option is set to later. While it exists, every Play resumes the
 * context, in case the browser suspended it.
 *
 * @requirement REQ-UI-009
 * @requirement REQ-AUD-001
 * @requirement REQ-AUD-002
 * @see docs/srs/07-ui.md
 * @see docs/srs/09-audio.md
 */

import { createSoundChain, type SoundChain } from '../audio/soundChain'

export interface VisualizerGraph {
  readonly context: AudioContext
  readonly analyser: AnalyserNode
  /** The equalizer and effect, when the graph was built with them. */
  readonly chain?: SoundChain
}

export interface AudioGraphDeps {
  createContext(): AudioContext
  /** Whether the user has interacted with the page, so the browser lets an AudioContext start. */
  hasUserActivation(): boolean
  /** How long to wait for a new context to start before giving up (and leaving the element alone). */
  startTimeoutMs?: number
  /** Builds the nodes between the source and the analyser; none when left out. */
  createChain?(context: AudioContext): SoundChain
}

const defaultDeps: AudioGraphDeps = {
  createContext: () => new AudioContext(),
  hasUserActivation: () => navigator.userActivation?.hasBeenActive ?? true,
  createChain: createSoundChain,
}

/** Analyser settings: 2048 samples gives a smooth wave and 1024 frequency bins to group into bars. */
const FFT_SIZE = 2048
const SMOOTHING = 0.8

const graphs = new WeakMap<HTMLMediaElement, VisualizerGraph>()
const pending = new WeakMap<HTMLMediaElement, Promise<VisualizerGraph | null>>()

type GraphListener = (audio: HTMLMediaElement, graph: VisualizerGraph) => void
const graphListeners = new Set<GraphListener>()

/** Calls `listener` whenever a graph is built (the sound settings apply themselves to it). */
export function onGraphBuilt(listener: GraphListener): () => void {
  graphListeners.add(listener)
  return () => graphListeners.delete(listener)
}

/** The element's graph, if it has been built. */
export function graphFor(audio: HTMLMediaElement): VisualizerGraph | undefined {
  return graphs.get(audio)
}

function resume(context: AudioContext) {
  if (context.state !== 'running' && context.state !== 'closed') void context.resume().catch(() => {})
}

async function startContext(context: AudioContext, timeoutMs: number): Promise<boolean> {
  if (context.state === 'running') return true
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    context.resume().catch(() => {}),
    new Promise<void>((resolve) => (timer = setTimeout(resolve, timeoutMs))),
  ])
  clearTimeout(timer)
  return (context.state as AudioContextState) === 'running' // changed while awaiting
}

/**
 * Routes `audio` through an analyser, or returns the graph it already has. Call from a user gesture, or right after
 * one. Resolves to null — leaving the element's audio path untouched — when the browser won't start audio yet.
 */
export function connectAnalyser(audio: HTMLMediaElement, deps: AudioGraphDeps = defaultDeps): Promise<VisualizerGraph | null> {
  const existing = graphs.get(audio)
  if (existing) {
    resume(existing.context)
    return Promise.resolve(existing)
  }
  const inProgress = pending.get(audio)
  if (inProgress) return inProgress
  if (!deps.hasUserActivation()) return Promise.resolve(null)

  const connecting = (async () => {
    let context: AudioContext
    try {
      context = deps.createContext()
    } catch {
      return null // no Web Audio: the visualizer just stays empty
    }
    if (!(await startContext(context, deps.startTimeoutMs ?? 1000))) {
      void context.close().catch(() => {})
      return null
    }
    const source = context.createMediaElementSource(audio)
    const analyser = context.createAnalyser()
    analyser.fftSize = FFT_SIZE
    analyser.smoothingTimeConstant = SMOOTHING
    const chain = deps.createChain?.(context)
    if (chain) {
      source.connect(chain.input)
      chain.output.connect(analyser)
    } else {
      source.connect(analyser)
    }
    analyser.connect(context.destination)
    const graph = { context, analyser, chain }
    graphListeners.forEach((listener) => listener(audio, graph))
    graphs.set(audio, graph)
    audio.addEventListener('play', () => resume(context))
    return graph
  })()
  pending.set(audio, connecting)
  void connecting.finally(() => pending.delete(audio))
  return connecting
}
