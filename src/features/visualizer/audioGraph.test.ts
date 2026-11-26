import { describe, expect, it, vi } from 'vitest'
import { connectAnalyser, graphFor, type AudioGraphDeps } from './audioGraph'

/** A fake AudioContext, recording how nodes get connected. */
function fakeContext({ startsRunning = true, canResume = true } = {}) {
  const connections: string[] = []
  const node = (name: string) => ({ connect: vi.fn((to: { name: string }) => connections.push(`${name}→${to.name}`)), name })
  const ctx = {
    state: startsRunning ? 'running' : 'suspended',
    destination: { name: 'destination' },
    resume: vi.fn(() => {
      if (canResume) ctx.state = 'running'
      return canResume ? Promise.resolve() : new Promise<void>(() => {}) // a blocked resume never settles
    }),
    close: vi.fn(() => {
      ctx.state = 'closed'
      return Promise.resolve()
    }),
    createMediaElementSource: vi.fn(() => node('source')),
    createAnalyser: vi.fn(() => ({ ...node('analyser'), fftSize: 0, smoothingTimeConstant: 0, frequencyBinCount: 4 })),
  }
  return { ctx, connections, asContext: ctx as unknown as AudioContext }
}

const deps = (context: AudioContext, activation = true): AudioGraphDeps => ({
  createContext: vi.fn(() => context),
  hasUserActivation: () => activation,
  startTimeoutMs: 10,
})

describe('REQ-UI-009: visualizer audio graph', () => {
  it('routes the element through an analyser to the speakers, once', async () => {
    const audio = document.createElement('audio')
    const { ctx, connections, asContext } = fakeContext()
    const d = deps(asContext)
    const graph = await connectAnalyser(audio, d)
    expect(graph).not.toBeNull()
    expect(graphFor(audio)).toBe(graph)
    expect(ctx.createMediaElementSource).toHaveBeenCalledWith(audio)
    expect(connections).toEqual(['source→analyser', 'analyser→destination'])

    expect(await connectAnalyser(audio, d)).toBe(graph)
    expect(d.createContext).toHaveBeenCalledTimes(1)
    expect(ctx.createMediaElementSource).toHaveBeenCalledTimes(1)
  })

  it('shares one graph between calls made at the same time', async () => {
    const audio = document.createElement('audio')
    const { asContext } = fakeContext({ startsRunning: false })
    const d = deps(asContext)
    const [a, b] = await Promise.all([connectAnalyser(audio, d), connectAnalyser(audio, d)])
    expect(a).toBe(b)
    expect(d.createContext).toHaveBeenCalledTimes(1)
  })

  it('starts a suspended context before routing the element', async () => {
    const audio = document.createElement('audio')
    const { ctx, asContext } = fakeContext({ startsRunning: false })
    expect(await connectAnalyser(audio, deps(asContext))).not.toBeNull()
    expect(ctx.resume).toHaveBeenCalled()
  })

  it('leaves the element alone when the browser won’t start audio', async () => {
    const audio = document.createElement('audio')
    const blocked = fakeContext({ startsRunning: false, canResume: false })
    expect(await connectAnalyser(audio, deps(blocked.asContext))).toBeNull()
    expect(blocked.ctx.createMediaElementSource).not.toHaveBeenCalled()
    expect(blocked.ctx.close).toHaveBeenCalled()
    expect(graphFor(audio)).toBeUndefined()

    // Without a user gesture yet, no context is even created.
    const d = deps(fakeContext().asContext, false)
    expect(await connectAnalyser(audio, d)).toBeNull()
    expect(d.createContext).not.toHaveBeenCalled()

    // Later, after a gesture, it works.
    expect(await connectAnalyser(audio, deps(fakeContext().asContext))).not.toBeNull()
  })

  it('resumes the context on every play', async () => {
    const audio = document.createElement('audio')
    const { ctx, asContext } = fakeContext()
    await connectAnalyser(audio, deps(asContext))
    ctx.state = 'suspended'
    audio.dispatchEvent(new Event('play'))
    expect(ctx.resume).toHaveBeenCalledTimes(1)
    expect(ctx.state).toBe('running')
  })
})

describe('REQ-AUD-001, REQ-AUD-002: the sound chain in the graph', () => {
  it('puts the equalizer and effect between the source and the analyser', async () => {
    const audio = document.createElement('audio')
    const { connections, asContext } = fakeContext()
    const chain = { input: { name: 'chainIn' }, output: { name: 'chainOut', connect: vi.fn((to: { name: string }) => connections.push(`chainOut→${to.name}`)) } }
    const built = vi.fn()
    const { onGraphBuilt } = await import('./audioGraph')
    const stop = onGraphBuilt(built)
    const graph = await connectAnalyser(audio, { ...deps(asContext), createChain: () => chain as never })
    stop()
    expect(connections).toEqual(['source→chainIn', 'chainOut→analyser', 'analyser→destination'])
    expect(graph?.chain).toBe(chain)
    expect(built).toHaveBeenCalledWith(audio, graph)
  })
})
