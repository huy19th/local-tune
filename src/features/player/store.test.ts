import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPlayerStore, type AudioLike, type PlayerDeps } from './store'

function fakeAudio() {
  const listeners = new Map<string, (() => void)[]>()
  let src = ''
  const audio = {
    get src() {
      return src
    },
    // As in a real audio element, loading a file resets the rate to the default rate.
    set src(value: string) {
      src = value
      audio.playbackRate = audio.defaultPlaybackRate
    },
    currentTime: 0,
    duration: NaN,
    volume: 1,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    preservesPitch: true,
    paused: true,
    /** When set, the next play() rejects with it. */
    playError: null as Error | null,
    async play() {
      if (audio.playError) {
        const err = audio.playError
        audio.playError = null
        throw err
      }
      audio.paused = false
    },
    pause() {
      audio.paused = true
    },
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener])
    },
    emit(type: string) {
      for (const listener of listeners.get(type) ?? []) listener()
    },
  }
  return audio
}

interface FakeSong {
  title: string
  /** File moved or deleted. */
  missing?: boolean
  /** Folder without permission. */
  noAccess?: boolean
}

function setup(songs: Record<string, FakeSong>, saved: Record<string, unknown> = {}, random?: () => number) {
  const audio = fakeAudio()
  const settings = new Map(Object.entries(saved))
  const log = { created: [] as string[], revoked: [] as string[], accessRequests: [] as string[], messages: [] as string[], grantOnRequest: true }
  let urlCount = 0
  const pageHide: (() => void)[] = []
  const deps: PlayerDeps = {
    audio: audio as AudioLike,
    async loadFile(id) {
      const song = songs[id]!
      if (song.missing) throw new DOMException('gone', 'NotFoundError')
      if (song.noAccess) throw new DOMException('denied', 'NotAllowedError')
      return new File(['x'], `${id}.mp3`)
    },
    async ensureAccess(id) {
      log.accessRequests.push(id)
      if (songs[id]!.noAccess && log.grantOnRequest) songs[id]!.noAccess = false
      return !songs[id]!.noAccess
    },
    describe: (id) => songs[id]?.title ?? id,
    urls: {
      create: (file) => {
        const url = `blob:${++urlCount}:${file.name}`
        log.created.push(url)
        return url
      },
      revoke: (url) => void log.revoked.push(url),
    },
    settings: { get: async (k) => settings.get(k), set: async (k, v) => void settings.set(k, v) },
    songsInLibrary: async (ids) => new Set(ids.filter((id) => id in songs)),
    onPageHide: (listener) => void pageHide.push(listener),
    notify: (message) => void log.messages.push(message),
    random,
  }
  const store = createPlayerStore(deps)
  return { store, audio, settings, log, deps, hidePage: () => pageHide.forEach((listener) => listener()) }
}

const songs = () => ({ a: { title: 'A' }, b: { title: 'B' }, c: { title: 'C' } }) as Record<string, FakeSong>
const current = (store: ReturnType<typeof setup>['store']) => store.getState().queue[store.getState().index]
const flush = () => new Promise((r) => setTimeout(r, 0))

describe('REQ-PLAY-001: play a song', () => {
  it('plays the chosen song', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    expect(store.getState()).toMatchObject({ status: 'playing', index: 1, error: null })
    expect(audio.src).toBe('blob:1:b.mp3')
    expect(audio.paused).toBe(false)
  })

  it('revokes the previous object URL when the song changes', async () => {
    const { store, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    await store.getState().next()
    expect(log.created).toEqual(['blob:1:a.mp3', 'blob:2:b.mp3'])
    expect(log.revoked).toEqual(['blob:1:a.mp3'])
  })

  it('pauses and resumes', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().togglePlay()
    expect(store.getState().status).toBe('paused')
    expect(audio.paused).toBe(true)
    store.getState().togglePlay()
    await flush()
    expect(store.getState().status).toBe('playing')
  })

  it('seeks', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().seek(42)
    expect(audio.currentTime).toBe(42)
    expect(store.getState().currentTime).toBe(42)
  })

  it('tracks time and duration from the audio element', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    audio.duration = 200
    audio.emit('durationchange')
    audio.currentTime = 12.5
    audio.emit('timeupdate')
    expect(store.getState()).toMatchObject({ duration: 200, currentTime: 12.5 })
  })

  it('remembers the volume between sessions', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    expect(first.store.getState().volume).toBe(0.8) // default
    first.store.getState().setVolume(0.35)
    expect(first.audio.volume).toBe(0.35)
    expect(first.settings.get('volume')).toBe(0.35)

    const next = setup(songs(), { volume: 0.35 })
    await next.store.getState().init()
    expect(next.store.getState().volume).toBe(0.35)
    expect(next.audio.volume).toBe(0.35)
  })

  it('ignores an invalid saved volume and clamps new values', async () => {
    const { store, audio } = setup(songs(), { volume: 'loud' })
    await store.getState().init()
    expect(store.getState().volume).toBe(0.8)
    store.getState().setVolume(3)
    expect(audio.volume).toBe(1)
  })

  it('shows an error and moves on when a file was moved or deleted', async () => {
    const list = songs()
    list.a!.missing = true
    const { store } = setup(list)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    await flush()
    expect(current(store)).toBe('b')
    expect(store.getState().status).toBe('playing')
    expect(store.getState().error).toBe('Couldn\'t play “A”: the file was moved or deleted.')
  })

  it('moves on when the browser cannot decode a file', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.emit('error')
    await flush()
    expect(current(store)).toBe('b')
    expect(store.getState().error).toBe('Couldn\'t play “A”: the file format is not supported.')
  })

  it('stops instead of looping when every song in the queue fails', async () => {
    const list = songs()
    for (const song of Object.values(list)) song.missing = true
    const { store } = setup(list)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    await flush()
    expect(store.getState().status).toBe('paused')
    expect(store.getState().error).toBe('Couldn\'t play “C”: the file was moved or deleted.')
  })

  it('ignores a slow load that a newer choice replaced', async () => {
    const { store, deps } = setup(songs())
    await store.getState().init()
    let release!: () => void
    const original = deps.loadFile
    deps.loadFile = async (id) => {
      if (id === 'a') await new Promise<void>((r) => (release = r))
      return original(id)
    }
    const slow = store.getState().playList(['a'], 0)
    await store.getState().playList(['c'], 0)
    release()
    await slow
    expect(current(store)).toBe('c')
    expect(store.getState().status).toBe('playing')
  })
})

describe('REQ-PLAY-002: play queue', () => {
  it('puts the whole list in the queue, starting at the chosen song', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 2)
    expect(store.getState().queue).toEqual(['a', 'b', 'c'])
    expect(current(store)).toBe('c')
  })

  it('starts the next song when one ends, and stops after the last', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.emit('ended')
    await flush()
    expect(current(store)).toBe('b')
    expect(store.getState().status).toBe('playing')

    audio.currentTime = 99
    audio.emit('ended')
    expect(store.getState()).toMatchObject({ status: 'paused', currentTime: 0, index: 1 })
    expect(audio.paused).toBe(true)
    expect(audio.currentTime).toBe(0)
  })

  it('"Next" goes forward and does nothing on the last song', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    await store.getState().next()
    expect(current(store)).toBe('b')
    await store.getState().next()
    expect(current(store)).toBe('b')
  })

  it('"Previous" goes back one song in one click, however far into the song', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 2)

    audio.currentTime = 95 // well into the song
    await store.getState().previous()
    expect(current(store)).toBe('b')

    audio.currentTime = 1
    await store.getState().previous()
    expect(current(store)).toBe('a')
  })

  it('"Previous" on the first song restarts it', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.currentTime = 40
    await store.getState().previous()
    expect(current(store)).toBe('a')
    expect(audio.currentTime).toBe(0)
  })

  it('jumps to a song in the queue', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    await store.getState().jumpTo(2)
    expect(current(store)).toBe('c')
  })

  it('ignores the previous song ending while the chosen one loads', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    const jump = store.getState().jumpTo(0)
    audio.emit('ended') // "b" was nearly over
    await jump
    await flush()
    expect(current(store)).toBe('a')
    expect(store.getState().status).toBe('playing')
  })

  it('opens and closes the queue panel', () => {
    const { store } = setup(songs())
    store.getState().toggleQueue()
    expect(store.getState().queueOpen).toBe(true)
    store.getState().toggleQueue()
    expect(store.getState().queueOpen).toBe(false)
  })
})

const fiveSongs = () =>
  ({ a: { title: 'A' }, b: { title: 'B' }, c: { title: 'C' }, d: { title: 'D' }, e: { title: 'E' } }) as Record<string, FakeSong>
/** Makes the shuffle predictable. */
const alwaysZero = () => 0

describe('REQ-PLAY-003: shuffle', () => {
  it('is off by default', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    expect(store.getState().shuffle).toBe(false)
  })

  it('plays the chosen song first, then the rest of the list in a random order', async () => {
    const { store } = setup(fiveSongs(), {}, alwaysZero)
    await store.getState().init()
    store.getState().toggleShuffle()
    await store.getState().playList(['a', 'b', 'c', 'd', 'e'], 1)
    expect(store.getState().queue).toEqual(['b', 'c', 'd', 'e', 'a'])
    expect(store.getState().index).toBe(0)
    expect(current(store)).toBe('b')
  })

  it('queues every song exactly once', async () => {
    const { store } = setup(fiveSongs())
    await store.getState().init()
    store.getState().toggleShuffle()
    await store.getState().playList(['a', 'b', 'c', 'd', 'e'], 3)
    expect(current(store)).toBe('d')
    expect([...store.getState().queue].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('turning it on keeps the current song playing and shuffles the others after it', async () => {
    const { store, log } = setup(fiveSongs(), {}, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd', 'e'], 2)
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['c', 'b', 'd', 'e', 'a'])
    expect(store.getState().index).toBe(0)
    expect(log.created).toHaveLength(1) // the song was not reloaded
  })

  it('turning it off goes back to the list order, at the current song', async () => {
    const { store } = setup(fiveSongs(), {}, alwaysZero)
    await store.getState().init()
    store.getState().toggleShuffle()
    await store.getState().playList(['a', 'b', 'c', 'd', 'e'], 1)
    await store.getState().next() // c
    await store.getState().next() // d
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(current(store)).toBe('d')
    expect(store.getState().index).toBe(3)
  })

  it('handles a list with the same song twice', async () => {
    const { store } = setup(songs(), {}, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'a'], 2)
    store.getState().toggleShuffle()
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'a'])
    expect(store.getState().index).toBe(2)
  })

  it('is remembered between sessions', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    first.store.getState().toggleShuffle()
    expect(first.settings.get('shuffle')).toBe(true)

    const next = setup(songs(), { shuffle: true })
    await next.store.getState().init()
    expect(next.store.getState().shuffle).toBe(true)
  })
})

describe('REQ-PLAY-004: loop', () => {
  it('cycles off → list → one song → off, and is remembered between sessions', async () => {
    const { store, settings } = setup(songs())
    await store.getState().init()
    expect(store.getState().loop).toBe('off')
    store.getState().cycleLoop()
    expect(store.getState().loop).toBe('all')
    store.getState().cycleLoop()
    expect(store.getState().loop).toBe('one')
    expect(settings.get('loop')).toBe('one')
    store.getState().cycleLoop()
    expect(store.getState().loop).toBe('off')

    const next = setup(songs(), { loop: 'all' })
    await next.store.getState().init()
    expect(next.store.getState().loop).toBe('all')
    const invalid = setup(songs(), { loop: 'forever' })
    await invalid.store.getState().init()
    expect(invalid.store.getState().loop).toBe('off')
  })

  it('loop list: starts the queue again after the last song', async () => {
    const { store, audio } = setup(songs(), { loop: 'all' })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 1)
    audio.emit('ended')
    await flush()
    expect(current(store)).toBe('a')
    expect(store.getState().status).toBe('playing')
  })

  it('loop list: "Next" on the last song goes to the first, "Previous" on the first to the last', async () => {
    const { store } = setup(songs(), { loop: 'all' })
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 2)
    await store.getState().next()
    expect(current(store)).toBe('a')
    await store.getState().previous()
    expect(current(store)).toBe('c')
  })

  it('loop list: keeps the shuffled order when it starts again', async () => {
    const { store, audio } = setup(fiveSongs(), { loop: 'all', shuffle: true }, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd', 'e'], 1)
    const order = [...store.getState().queue]
    await store.getState().jumpTo(4)
    audio.emit('ended')
    await flush()
    expect(store.getState().queue).toEqual(order)
    expect(store.getState().index).toBe(0)
  })

  it('loop list: a failing last song moves on to the first', async () => {
    const list = songs()
    list.b!.missing = true
    const { store } = setup(list, { loop: 'all' })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 1)
    await flush()
    expect(current(store)).toBe('a')
    expect(store.getState().status).toBe('playing')
  })

  it('loop list: stops when every song in the queue fails', async () => {
    const list = songs()
    for (const song of Object.values(list)) song.missing = true
    const { store } = setup(list, { loop: 'all' })
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    await flush()
    expect(store.getState().status).toBe('paused')
  })

  it('loop one song: plays the current song again when it ends, without reloading the file', async () => {
    const { store, audio, log } = setup(songs(), { loop: 'one' })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.currentTime = 99
    audio.paused = true // the browser pauses at the end
    audio.emit('ended')
    await flush()
    expect(current(store)).toBe('a')
    expect(audio.currentTime).toBe(0)
    expect(audio.paused).toBe(false)
    expect(store.getState().status).toBe('playing')
    expect(log.created).toHaveLength(1)
  })

  it('loop one song: "Next" and "Previous" still change the song', async () => {
    const { store } = setup(songs(), { loop: 'one' })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    await store.getState().next()
    expect(current(store)).toBe('b')
    await store.getState().previous()
    expect(current(store)).toBe('a')
  })
})

describe('REQ-SRC-003: songs from folders without access', () => {
  it('asks for access when such a song is played, then plays it', async () => {
    const list = songs()
    list.b!.noAccess = true
    const { store, log } = setup(list)
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 1)
    expect(log.accessRequests).toEqual(['b'])
    expect(store.getState()).toMatchObject({ status: 'playing', error: null })
  })

  it('explains, and plays nothing, when access is not given', async () => {
    const list = songs()
    list.b!.noAccess = true
    const { store, log, audio } = setup(list)
    log.grantOnRequest = false
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 1)
    expect(store.getState().status).toBe('paused')
    expect(store.getState().error).toBe('“B” is in a folder Local Tune needs access to.')
    expect(audio.src).toBe('')
  })

  it('skips such songs during auto-advance without prompting (no click to prompt from)', async () => {
    const list = songs()
    list.b!.noAccess = true
    const { store, audio, log } = setup(list)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    log.accessRequests.length = 0
    audio.emit('ended')
    await flush()
    expect(log.accessRequests).toEqual([])
    expect(current(store)).toBe('c')
    expect(store.getState().error).toBe('Couldn\'t play “B”: no permission to read its folder.')
  })
})

describe('REQ-PLAY-005: add to queue', () => {
  it('adds songs after the queue without interrupting the current song', async () => {
    const { store } = setup({ ...songs(), d: { title: 'D' } })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    store.getState().addToQueue(['c', 'd'])
    expect(store.getState().queue).toEqual(['a', 'b', 'c', 'd'])
    expect(store.getState()).toMatchObject({ index: 0, status: 'playing' })
  })

  it('adds songs at the end when shuffled, and keeps them when shuffle is turned off', async () => {
    const { store } = setup({ ...songs(), d: { title: 'D' } }, { shuffle: true })
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 1)
    store.getState().addToQueue(['c', 'd'])
    expect(store.getState().queue.slice(2)).toEqual(['c', 'd'])
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'c', 'd'])
    expect(current(store)).toBe('b')
  })

  it('with an empty queue, makes the first added song current and Play starts it', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    store.getState().addToQueue(['b', 'c'])
    expect(store.getState()).toMatchObject({ queue: ['b', 'c'], index: 0, status: 'paused' })
    store.getState().togglePlay()
    await flush()
    expect(store.getState().status).toBe('playing')
    expect(current(store)).toBe('b')
  })
})

describe('REQ-PLAY-006: play next', () => {
  it('puts songs right after the current one without interrupting it', async () => {
    const { store } = setup({ ...songs(), d: { title: 'D' } })
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    store.getState().playNext(['d'])
    expect(store.getState().queue).toEqual(['a', 'b', 'd', 'c'])
    expect(store.getState()).toMatchObject({ index: 1, status: 'playing' })
    await store.getState().next()
    expect(current(store)).toBe('d')
  })

  it('keeps them after the current song when shuffle is turned off', async () => {
    const { store } = setup({ ...songs(), d: { title: 'D' } }, { shuffle: true })
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    store.getState().playNext(['d'])
    const { queue, index } = store.getState()
    expect(queue[index + 1]).toBe('d')
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'd', 'b', 'c'])
    expect(current(store)).toBe('a')
  })

  it('with an empty queue, makes the song current, paused', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    store.getState().playNext(['b'])
    expect(store.getState()).toMatchObject({ queue: ['b'], index: 0, status: 'paused' })
  })
})

describe('REQ-PLAY-007: reorder the queue', () => {
  const fourSongs = () => ({ ...songs(), d: { title: 'D' } })

  it('moves a song without interrupting the current one, and Next follows the new order', async () => {
    const { store, log } = setup(fourSongs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd'], 1)
    store.getState().moveInQueue(3, 0)
    expect(store.getState()).toMatchObject({ queue: ['d', 'a', 'b', 'c'], index: 2, status: 'playing' })
    expect(log.created).toHaveLength(1)
    await store.getState().next()
    expect(current(store)).toBe('c')
  })

  it('moves the current song, which keeps playing', async () => {
    const { store } = setup(fourSongs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd'], 0)
    store.getState().moveInQueue(0, 2)
    expect(store.getState()).toMatchObject({ queue: ['b', 'c', 'a', 'd'], index: 2, status: 'playing' })
  })

  it('keeps the new order when shuffle is turned on and off again', async () => {
    const { store } = setup(fourSongs(), {}, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd'], 0)
    store.getState().moveInQueue(3, 1)
    store.getState().toggleShuffle()
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'd', 'b', 'c'])
    expect(current(store)).toBe('a')
  })

  it('when shuffled, goes back to the list order once shuffle is turned off', async () => {
    const { store } = setup(fourSongs(), { shuffle: true }, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'd'], 0)
    const shuffled = store.getState().queue
    store.getState().moveInQueue(1, 3)
    expect(store.getState().queue).toEqual([shuffled[0], shuffled[2], shuffled[3], shuffled[1]])
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'c', 'd'])
    expect(current(store)).toBe('a')
  })
})

describe('REQ-PLAY-008: remove a song from the queue', () => {
  it('removes another song without interrupting the current one', async () => {
    const { store, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    store.getState().removeFromQueue(0)
    expect(store.getState()).toMatchObject({ queue: ['b', 'c'], index: 0, status: 'playing' })
    store.getState().removeFromQueue(1)
    expect(store.getState()).toMatchObject({ queue: ['b'], index: 0, status: 'playing' })
    expect(log.created).toHaveLength(1)
  })

  it('removing the playing song plays the one after it', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 1)
    store.getState().removeFromQueue(1)
    await flush()
    expect(store.getState()).toMatchObject({ queue: ['a', 'c'], index: 1, status: 'playing' })
  })

  it('removing the paused song makes the one after it current, paused, and Play starts it', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    store.getState().togglePlay()
    store.getState().removeFromQueue(0)
    expect(store.getState()).toMatchObject({ queue: ['b', 'c'], index: 0, status: 'paused' })
    store.getState().togglePlay()
    await flush()
    expect(store.getState().status).toBe('playing')
    expect(audio.src).toContain('b.mp3')
  })

  it('removing the last song, current and playing, makes the one before it current, paused', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 2)
    store.getState().removeFromQueue(2)
    expect(store.getState()).toMatchObject({ queue: ['a', 'b'], index: 1, status: 'paused' })
    expect(audio.paused).toBe(true)
  })

  it('removing the only song empties the queue and closes the panel', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().toggleQueue()
    store.getState().removeFromQueue(0)
    expect(store.getState()).toMatchObject({ queue: [], index: -1, status: 'idle', queueOpen: false })
    expect(audio.paused).toBe(true)
  })

  it('removes only the clicked entry of a song queued twice, and keeps the order when shuffle is toggled', async () => {
    const { store } = setup(songs(), {}, alwaysZero)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c', 'b'], 0)
    store.getState().removeFromQueue(3)
    expect(store.getState().queue).toEqual(['a', 'b', 'c'])
    store.getState().toggleShuffle()
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'c'])
  })
})

describe('REQ-PLAY-010: end a paused song', () => {
  async function paused(saved: Record<string, unknown> = {}, index = 0) {
    const context = setup(songs(), saved)
    await context.store.getState().init()
    await context.store.getState().playList(['a', 'b'], index)
    context.store.getState().togglePlay()
    expect(context.store.getState().status).toBe('paused')
    return context
  }

  it('plays the next song', async () => {
    const { store } = await paused()
    store.getState().endSong()
    await flush()
    expect(current(store)).toBe('b')
    expect(store.getState().status).toBe('playing')
  })

  it('stops at 0:00 on the last song', async () => {
    const { store, audio } = await paused({}, 1)
    audio.currentTime = 99
    store.getState().endSong()
    expect(current(store)).toBe('b')
    expect(store.getState()).toMatchObject({ status: 'paused', currentTime: 0 })
    expect(audio.currentTime).toBe(0)
  })

  it('wraps round when the queue loops', async () => {
    const { store } = await paused({ loop: 'all' }, 1)
    store.getState().endSong()
    await flush()
    expect(current(store)).toBe('a')
    expect(store.getState().status).toBe('playing')
  })

  it('plays the same song again when looping one song', async () => {
    const { store, audio } = await paused({ loop: 'one' })
    audio.currentTime = 99
    store.getState().endSong()
    await flush()
    expect(current(store)).toBe('a')
    expect(audio.currentTime).toBe(0)
    expect(store.getState().status).toBe('playing')
  })

  it('does nothing with no song', async () => {
    const { store } = setup(songs())
    await store.getState().init()
    store.getState().endSong()
    expect(store.getState()).toMatchObject({ status: 'idle', index: -1 })
  })
})

describe('REQ-PLAY-013: sleep timer', () => {
  const MESSAGE = 'Paused by the sleep timer'
  const minutes = (n: number) => n * 60_000

  beforeEach(() => {
    // Only the clock and the interval: `flush()` needs a real setTimeout.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('timed', () => {
    it('counts down, then pauses a playing song at its position and says so', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      audio.currentTime = 12
      store.getState().setSleepTimer(15)
      expect(store.getState()).toMatchObject({ sleepTimer: 15, sleepSecondsLeft: 900 })

      vi.advanceTimersByTime(minutes(1))
      expect(store.getState().sleepSecondsLeft).toBe(840)
      expect(audio.paused).toBe(false)

      vi.advanceTimersByTime(minutes(14))
      expect(audio.paused).toBe(true)
      expect(audio.currentTime).toBe(12)
      expect(store.getState()).toMatchObject({ status: 'paused', index: 0, sleepTimer: null, sleepSecondsLeft: 0 })
      expect(log.messages).toEqual([MESSAGE])
    })

    it('Play continues after it ran out, and it stays off', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      const { src } = audio
      store.getState().setSleepTimer(15)
      vi.advanceTimersByTime(minutes(15))

      store.getState().togglePlay()
      await flush()
      expect(audio.src).toBe(src)
      expect(store.getState().status).toBe('playing')
      vi.advanceTimersByTime(minutes(100))
      expect(audio.paused).toBe(false)
      expect(log.messages).toEqual([MESSAGE])
    })

    it("doesn't start a song that is loading when it runs out; Play loads it", async () => {
      const { store, audio, deps, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer(15)
      const { loadFile } = deps
      let finishLoad = () => {}
      deps.loadFile = async (id) => {
        await new Promise<void>((resolve) => (finishLoad = resolve))
        return loadFile(id)
      }
      void store.getState().next()
      await flush()
      expect(store.getState()).toMatchObject({ status: 'loading', index: 1 })

      vi.advanceTimersByTime(minutes(15))
      finishLoad()
      await flush()
      expect(store.getState()).toMatchObject({ status: 'paused', index: 1 })
      expect(audio.src).toBe('blob:1:a.mp3')
      expect(audio.paused).toBe(true)
      expect(log.messages).toEqual([MESSAGE])

      deps.loadFile = loadFile
      store.getState().togglePlay()
      await flush()
      expect(audio.src).toBe('blob:2:b.mp3')
      expect(store.getState().status).toBe('playing')
    })

    it('keeps counting while paused, and turns off with no message if nothing is playing', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer(15)
      store.getState().togglePlay()
      vi.advanceTimersByTime(minutes(10))
      expect(store.getState().sleepSecondsLeft).toBe(300)

      vi.advanceTimersByTime(minutes(5))
      expect(store.getState()).toMatchObject({ status: 'paused', sleepTimer: null })
      expect(audio.paused).toBe(true)
      expect(log.messages).toEqual([])
    })

    it("isn't changed by moving to another song or by the speed", async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer(15)
      store.getState().setSpeed(2)
      vi.advanceTimersByTime(minutes(10))
      await store.getState().next()
      expect(store.getState().sleepSecondsLeft).toBe(300)

      vi.advanceTimersByTime(minutes(5))
      expect(audio.paused).toBe(true)
    })

    it('choosing another time replaces it and counts from its full time', async () => {
      const { store } = setup(songs())
      await store.getState().init()
      store.getState().setSleepTimer(15)
      vi.advanceTimersByTime(minutes(10))
      store.getState().setSleepTimer(30)
      expect(store.getState()).toMatchObject({ sleepTimer: 30, sleepSecondsLeft: 1800 })

      vi.advanceTimersByTime(minutes(5))
      expect(store.getState()).toMatchObject({ sleepTimer: 30, sleepSecondsLeft: 1500 })
    })

    it('turning it off lets playback carry on', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer(15)
      store.getState().setSleepTimer(null)
      expect(store.getState()).toMatchObject({ sleepTimer: null, sleepSecondsLeft: 0 })

      vi.advanceTimersByTime(minutes(30))
      expect(audio.paused).toBe(false)
      expect(log.messages).toEqual([])
    })

    it('pauses as soon as the app runs again after the computer slept past the end', async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer(15)
      vi.advanceTimersByTime(minutes(1))

      // The clock jumps with no timers run in between, unlike advanceTimersByTime.
      vi.setSystemTime(Date.now() + minutes(60))
      expect(audio.paused).toBe(false)
      vi.advanceTimersByTime(1000)
      expect(audio.paused).toBe(true)
    })

    it('never starts playback, and works with no song loaded', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      store.getState().setSleepTimer(15)
      expect(audio.paused).toBe(true)
      expect(store.getState().status).toBe('idle')

      vi.advanceTimersByTime(minutes(15))
      expect(store.getState()).toMatchObject({ status: 'idle', sleepTimer: null })
      expect(log.messages).toEqual([])
    })
  })

  describe('after this song', () => {
    it('makes the next song current, paused at 0:00, and turns off', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b', 'c'], 0)
      store.getState().setSleepTimer('song')
      expect(store.getState()).toMatchObject({ sleepTimer: 'song' })
      audio.paused = true
      audio.emit('ended')
      await flush()

      expect(store.getState()).toMatchObject({ index: 1, status: 'paused', currentTime: 0, sleepTimer: null })
      expect(audio.src).toBe('blob:1:a.mp3')
      expect(log.messages).toEqual([MESSAGE])

      store.getState().togglePlay()
      await flush()
      expect(audio.src).toBe('blob:2:b.mp3')
      expect(store.getState()).toMatchObject({ status: 'playing', index: 1 })
    })

    it('the next song can be seeked before Play, without touching the file still loaded', async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().setSleepTimer('song')
      audio.currentTime = 100
      audio.emit('ended')

      store.getState().seek(30)
      expect(audio.currentTime).toBe(100)
      expect(store.getState().currentTime).toBe(30)
    })

    it('stops as usual after the last song', async () => {
      const { store, audio, log } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 1)
      store.getState().setSleepTimer('song')
      audio.currentTime = 100
      audio.emit('ended')

      expect(store.getState()).toMatchObject({ index: 1, status: 'paused', currentTime: 0, sleepTimer: null })
      expect(audio.currentTime).toBe(0)
      expect(log.messages).toEqual([MESSAGE])
    })

    it("doesn't play the song again with loop one song", async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().cycleLoop()
      store.getState().cycleLoop()
      store.getState().setSleepTimer('song')
      audio.paused = true
      audio.currentTime = 100
      audio.emit('ended')
      await flush()

      expect(store.getState()).toMatchObject({ index: 0, status: 'paused', currentTime: 0, sleepTimer: null })
      expect(audio.paused).toBe(true)
      expect(audio.currentTime).toBe(0)
    })

    it('leads from the last song to the first, paused, with loop list', async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 1)
      store.getState().cycleLoop()
      store.getState().setSleepTimer('song')
      audio.emit('ended')
      await flush()

      expect(store.getState()).toMatchObject({ index: 0, status: 'paused', sleepTimer: null })
    })

    it('applies to the song that is current when it ends', async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b', 'c'], 0)
      store.getState().setSleepTimer('song')
      await store.getState().next()
      expect(store.getState()).toMatchObject({ index: 1, status: 'playing', sleepTimer: 'song' })

      audio.emit('ended')
      expect(store.getState()).toMatchObject({ index: 2, status: 'paused', sleepTimer: null })
    })

    it('a paused song ended from the keyboard counts as ending', async () => {
      const { store, audio } = setup(songs())
      await store.getState().init()
      await store.getState().playList(['a', 'b'], 0)
      store.getState().togglePlay()
      store.getState().setSleepTimer('song')
      store.getState().endSong()
      await flush()

      expect(store.getState()).toMatchObject({ index: 1, status: 'paused', sleepTimer: null })
      expect(audio.src).toBe('blob:1:a.mp3')
    })
  })

  it("isn't remembered between sessions", async () => {
    const { store, settings } = setup(songs())
    await store.getState().init()
    store.getState().setSleepTimer(15)
    await flush()
    expect([...settings.keys()].filter((key) => /sleep/i.test(key))).toEqual([])

    const reopened = createPlayerStore(setup(songs(), Object.fromEntries(settings)).deps)
    await reopened.getState().init()
    expect(reopened.getState().sleepTimer).toBeNull()
  })
})

describe('REQ-PLAY-012: playback speed', () => {
  it('starts at 1x', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    expect(store.getState().speed).toBe(1)
    expect(audio.playbackRate).toBe(1)
  })

  it('applies a new speed at once, keeping a playing song playing from the same position', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.currentTime = 12
    const src = audio.src
    store.getState().setSpeed(1.5)
    expect(store.getState().speed).toBe(1.5)
    expect(audio.playbackRate).toBe(1.5)
    expect(audio).toMatchObject({ src, currentTime: 12, paused: false })
    expect(store.getState().status).toBe('playing')
  })

  it('leaves a paused song paused, and plays it at the new speed', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().togglePlay()
    store.getState().setSpeed(0.75)
    expect(audio.paused).toBe(true)
    expect(store.getState().status).toBe('paused')
    store.getState().togglePlay()
    await flush()
    expect(audio.paused).toBe(false)
    expect(audio.playbackRate).toBe(0.75)
  })

  it('keeps the speed when the song changes', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    store.getState().setSpeed(2)

    audio.emit('ended')
    await flush()
    expect(current(store)).toBe('b')
    expect(audio.playbackRate).toBe(2)

    await store.getState().next()
    expect(audio.playbackRate).toBe(2)
    await store.getState().previous()
    expect(audio.playbackRate).toBe(2)
    await store.getState().jumpTo(2)
    expect(audio.playbackRate).toBe(2)
    await store.getState().playList(['b', 'a'], 0)
    expect(audio.playbackRate).toBe(2)
  })

  it('keeps the speed when looping one song', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().cycleLoop()
    store.getState().cycleLoop()
    store.getState().setSpeed(1.25)
    audio.emit('ended')
    await flush()
    expect(audio.playbackRate).toBe(1.25)
  })

  it('applies a speed set with no song loaded to the song that plays next', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    store.getState().setSpeed(0.5)
    await store.getState().playList(['a'], 0)
    expect(audio.playbackRate).toBe(0.5)
  })

  it('applies a speed set while a song is loading', async () => {
    const { store, audio } = setup(songs())
    await store.getState().init()
    const playing = store.getState().playList(['a'], 0)
    store.getState().setSpeed(1.5)
    await playing
    expect(store.getState().status).toBe('playing')
    expect(audio.playbackRate).toBe(1.5)
  })

  it('is remembered between sessions, and a restored session plays at that speed', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    first.store.getState().setSpeed(1.5)
    expect(first.settings.get('playbackRate')).toBe(1.5)

    const { store, audio } = setup(songs(), {
      playbackRate: 1.5,
      session: { list: ['a'], positions: [0], index: 0 },
      sessionTime: 30,
    })
    await store.getState().init()
    expect(store.getState().speed).toBe(1.5)
    store.getState().togglePlay()
    await flush()
    expect(audio.paused).toBe(false)
    expect(audio.playbackRate).toBe(1.5)
  })

  it.each([[3], [0], ['fast'], [null]])('counts a saved value of %j as 1x, with no error', async (saved) => {
    const { store, audio } = setup(songs(), { playbackRate: saved })
    await store.getState().init()
    expect(store.getState()).toMatchObject({ speed: 1, error: null })
    expect(audio.playbackRate).toBe(1)
  })

  it("saves the position in the song, whatever the speed", async () => {
    const { store, audio, settings } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().setSpeed(2)
    audio.currentTime = 40
    audio.emit('timeupdate')
    expect(store.getState().currentTime).toBe(40)
    expect(settings.get('sessionTime')).toBe(40)
  })
})

describe('REQ-TAG-001: reload a song whose file was rewritten', () => {
  it('opens the current song again at the same position, still playing', async () => {
    const { store, audio, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.currentTime = 42
    await store.getState().reloadSong('a')
    expect(log.created).toHaveLength(2)
    expect(log.revoked).toEqual([log.created[0]])
    expect(audio.src).toBe(log.created[1])
    expect(audio.currentTime).toBe(42)
    expect(store.getState()).toMatchObject({ index: 0, status: 'playing' })
  })

  it('keeps a paused song paused, and leaves other songs alone', async () => {
    const { store, audio, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    store.getState().togglePlay()
    await store.getState().reloadSong('b')
    expect(log.created).toHaveLength(1)
    await store.getState().reloadSong('a')
    expect(log.created).toHaveLength(2)
    expect(audio.paused).toBe(true)
    expect(store.getState().status).toBe('paused')
  })
})

describe('REQ-PLAY-009: resume the previous listening session', () => {
  /** A new app start on what the first one saved. */
  const reopen = async (settings: Map<string, unknown>, list = songs()) => {
    const next = setup(list, Object.fromEntries(settings))
    await next.store.getState().init()
    return next
  }
  const session = (list: string[], positions: number[], index: number, sessionTime = 0) => ({
    session: { list, positions, index },
    sessionTime,
  })

  it('brings back the queue, current song and position, paused, without opening a file or asking for access', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    await first.store.getState().playList(['a', 'b', 'c'], 1)
    first.audio.currentTime = 83
    first.audio.emit('timeupdate')

    const { store, audio, log } = await reopen(first.settings)
    expect(store.getState()).toMatchObject({ queue: ['a', 'b', 'c'], index: 1, status: 'paused', currentTime: 83, queueOpen: false })
    expect(audio.paused).toBe(true)
    expect(audio.src).toBe('')
    expect(log.created).toEqual([])
    expect(log.accessRequests).toEqual([])
  })

  it('Play continues from the saved position, asking for access', async () => {
    const list = songs()
    list.b!.noAccess = true
    const { store, audio, log } = setup(list, session(['a', 'b'], [0, 1], 1, 83))
    await store.getState().init()
    store.getState().togglePlay()
    await flush()
    expect(log.accessRequests).toEqual(['b'])
    audio.duration = 200
    audio.emit('durationchange')
    expect(audio.currentTime).toBe(83)
    expect(store.getState()).toMatchObject({ status: 'playing', currentTime: 83 })
  })

  it('stays paused at the saved position when access is refused', async () => {
    const list = songs()
    list.b!.noAccess = true
    const { store, log } = setup(list, session(['a', 'b'], [0, 1], 1, 83))
    log.grantOnRequest = false
    await store.getState().init()
    store.getState().togglePlay()
    await flush()
    expect(store.getState()).toMatchObject({ status: 'paused', index: 1, currentTime: 83 })
    expect(store.getState().error).toContain('needs access')
  })

  it('saves a seek before Play, and playback starts from it', async () => {
    const { store, audio, settings } = setup(songs(), session(['a', 'b'], [0, 1], 0, 83))
    await store.getState().init()
    store.getState().seek(20)
    expect(settings.get('sessionTime')).toBe(20)
    store.getState().togglePlay()
    await flush()
    audio.duration = 200
    audio.emit('durationchange')
    expect(audio.currentTime).toBe(20)
  })

  it('"Next" on the restored queue starts the next song from 0:00', async () => {
    const { store, audio } = setup(songs(), session(['a', 'b'], [0, 1], 0, 83))
    await store.getState().init()
    await store.getState().next()
    audio.duration = 200
    audio.emit('durationchange')
    expect(current(store)).toBe('b')
    expect(audio.currentTime).toBe(0)
    expect(store.getState()).toMatchObject({ status: 'playing', currentTime: 0 })
  })

  it('brings back the shuffled order, and turning shuffle off goes back to the list order', async () => {
    const first = setup(songs(), {}, () => 0)
    await first.store.getState().init()
    first.store.getState().toggleShuffle()
    await first.store.getState().playList(['a', 'b', 'c'], 0)
    first.store.getState().addToQueue(['a'])
    expect(first.store.getState().queue).toEqual(['a', 'c', 'b', 'a'])

    const { store } = await reopen(first.settings)
    expect(store.getState().shuffle).toBe(true)
    expect(store.getState().queue).toEqual(['a', 'c', 'b', 'a'])
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['a', 'b', 'c', 'a'])
  })

  it('saves the position about every 5 seconds of playing, on pause and when the page closes', async () => {
    const { store, audio, settings, hidePage } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    audio.currentTime = 4
    audio.emit('timeupdate')
    expect(settings.get('sessionTime')).toBe(0)
    audio.currentTime = 5
    audio.emit('timeupdate')
    expect(settings.get('sessionTime')).toBe(5)
    audio.currentTime = 6
    audio.emit('timeupdate')
    audio.emit('pause')
    expect(settings.get('sessionTime')).toBe(6)
    audio.currentTime = 7
    audio.emit('timeupdate')
    hidePage()
    expect(settings.get('sessionTime')).toBe(7)
  })

  it('leaves other songs that are no longer in the library out of the queue', async () => {
    const list = songs()
    delete list.a
    const { store } = setup(list, session(['a', 'b', 'c'], [2, 0, 1], 2, 83))
    await store.getState().init()
    expect(store.getState()).toMatchObject({ queue: ['c', 'b'], index: 1, currentTime: 83 })
    store.getState().toggleShuffle()
    store.getState().toggleShuffle()
    expect(store.getState().queue).toEqual(['b', 'c'])
    expect(current(store)).toBe('b')
  })

  it('does not resume when the current song is gone, and resumes if it comes back', async () => {
    const list = songs()
    delete list.b
    const saved = session(['a', 'b'], [0, 1], 1, 83)
    const { store, settings, hidePage } = setup(list, saved)
    await store.getState().init()
    expect(store.getState()).toMatchObject({ queue: [], index: -1, status: 'idle', currentTime: 0, error: null })

    // Nothing new played: still saved.
    store.getState().toggleShuffle()
    hidePage()
    expect(settings.get('session')).toEqual(saved.session)
    expect(settings.get('sessionTime')).toBe(83)
    const { store: back } = await reopen(settings)
    expect(back.getState()).toMatchObject({ queue: ['a', 'b'], index: 1, currentTime: 83 })
  })

  it('replaces a session that was not resumed once something new plays', async () => {
    const list = songs()
    delete list.b
    const { store, settings } = setup(list, session(['a', 'b'], [0, 1], 1, 83))
    await store.getState().init()
    await store.getState().playList(['c'], 0)
    expect(settings.get('session')).toEqual({ list: ['c'], positions: [0], index: 0, added: [] })
    expect(settings.get('sessionTime')).toBe(0)
  })

  it('starts empty when the queue was emptied', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    await first.store.getState().playList(['a'], 0)
    first.store.getState().removeFromQueue(0)
    const { store } = await reopen(first.settings)
    expect(store.getState()).toMatchObject({ queue: [], index: -1, status: 'idle' })
  })

  it.each([
    ['not an object', 'junk'],
    ['a list of the wrong type', { list: [1], positions: [0], index: 0 }],
    ['positions that do not match', { list: ['a'], positions: [0, 1], index: 0 }],
    ['a position outside the list', { list: ['a'], positions: [3], index: 0 }],
    ['an index outside the queue', { list: ['a'], positions: [0], index: 1 }],
  ])('starts empty with no error when the saved data is unreadable: %s', async (_name, saved) => {
    const { store } = setup(songs(), { session: saved })
    await store.getState().init()
    expect(store.getState()).toMatchObject({ queue: [], index: -1, status: 'idle', error: null })
  })

  it('ignores an unreadable saved position', async () => {
    const { store } = setup(songs(), { ...session(['a'], [0], 0), sessionTime: 'late' })
    await store.getState().init()
    expect(store.getState()).toMatchObject({ queue: ['a'], currentTime: 0 })
  })

  it('starts from 0:00 when the saved position is past the end of the song', async () => {
    const { store, audio } = setup(songs(), session(['a'], [0], 0, 300))
    await store.getState().init()
    store.getState().togglePlay()
    await flush()
    audio.duration = 200
    audio.emit('durationchange')
    expect(audio.currentTime).toBe(0)
    expect(store.getState().currentTime).toBe(0)
  })

  it('restores the exact position even near the end of the song', async () => {
    const { store, audio } = setup(songs(), session(['a'], [0], 0, 199.5))
    await store.getState().init()
    store.getState().togglePlay()
    await flush()
    audio.duration = 200
    audio.emit('durationchange')
    expect(audio.currentTime).toBe(199.5)
  })

  it('brings a queue that played to its end back stopped at 0:00 on the last song', async () => {
    const first = setup(songs())
    await first.store.getState().init()
    await first.store.getState().playList(['a', 'b'], 1)
    first.audio.currentTime = 200
    first.audio.emit('timeupdate')
    first.audio.emit('ended')
    const { store } = await reopen(first.settings)
    expect(store.getState()).toMatchObject({ queue: ['a', 'b'], index: 1, status: 'paused', currentTime: 0 })
  })
})

describe('REQ-AUD-002: speed set by a sound effect', () => {
  it("replaces the user's speed, lets the pitch follow it, and gives the user's speed back when cleared", async () => {
    const { store, audio, settings } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    store.getState().setSpeed(1.5)
    store.getState().setSpeedOverride(0.8)
    expect(audio).toMatchObject({ playbackRate: 0.8, defaultPlaybackRate: 0.8, preservesPitch: false })
    expect(store.getState()).toMatchObject({ speed: 1.5, speedOverride: 0.8 })

    // The user's speed changes underneath, but the effect still sets what is heard; nothing is saved for the effect.
    store.getState().setSpeed(2)
    expect(audio.playbackRate).toBe(0.8)
    expect(settings.get('playbackRate')).toBe(2)

    store.getState().next()
    await flush()
    expect(audio.playbackRate).toBe(0.8)

    store.getState().setSpeedOverride(null)
    expect(audio).toMatchObject({ playbackRate: 2, preservesPitch: true })
  })
})

describe('REQ-TAG-002: let go of a playing song’s file while it is rewritten', () => {
  it('lets go of the file, stays current, then carries on from the same position', async () => {
    const { store, audio, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    audio.currentTime = 42
    store.getState().releaseSong('a')
    expect(audio.src).toBe('')
    expect(audio.paused).toBe(true)
    expect(log.revoked).toEqual([log.created[0]])
    // Emptying the element fires error and pause events: neither is a failure nor a pause by the user.
    audio.emit('error')
    audio.emit('pause')
    expect(store.getState()).toMatchObject({ index: 0, status: 'playing', error: null })

    await store.getState().reloadSong('a')
    expect(audio.src).toBe(log.created[1])
    expect(audio.currentTime).toBe(42)
    expect(audio.paused).toBe(false)
    expect(store.getState().status).toBe('playing')
  })

  it('keeps a pause made meanwhile, and leaves other songs alone', async () => {
    const { store, audio, log } = setup(songs())
    await store.getState().init()
    await store.getState().playList(['a', 'b'], 0)
    store.getState().releaseSong('b')
    expect(audio.src).toBe(log.created[0])

    store.getState().releaseSong('a')
    store.getState().togglePlay()
    expect(store.getState().status).toBe('paused')
    await store.getState().reloadSong('a')
    expect(audio.src).toBe(log.created[1])
    expect(audio.paused).toBe(true)
    expect(store.getState().status).toBe('paused')
  })
})

describe('REQ-PLAY-015: "Added" labels in the queue', () => {
  const fourSongs = () => ({ ...songs(), d: { title: 'D' }, e: { title: 'E' } }) as Record<string, FakeSong>
  const labels = (store: ReturnType<typeof setup>['store']) =>
    store.getState().queue.filter((_, i) => store.getState().added[i])

  it('marks songs added with Play next and Add to queue, not the list that was played', async () => {
    const { store } = setup(fourSongs())
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    expect(store.getState().added).toEqual([false, false, false])
    store.getState().addToQueue(['d'])
    store.getState().playNext(['e'])
    expect(store.getState().queue).toEqual(['a', 'e', 'b', 'c', 'd'])
    expect(store.getState().added).toEqual([false, true, false, false, true])
  })

  it('the label follows its song when dragged, with shuffle off and on, and when shuffle is toggled', async () => {
    const { store } = setup(fourSongs(), {}, () => 0.5)
    await store.getState().init()
    await store.getState().playList(['a', 'b', 'c'], 0)
    store.getState().addToQueue(['d'])
    store.getState().moveInQueue(3, 1)
    expect(store.getState().queue).toEqual(['a', 'd', 'b', 'c'])
    expect(labels(store)).toEqual(['d'])
    store.getState().toggleShuffle()
    expect(labels(store)).toEqual(['d'])
    const at = store.getState().queue.indexOf('d')
    store.getState().moveInQueue(at, store.getState().queue.length - 1)
    expect(labels(store)).toEqual(['d'])
    store.getState().toggleShuffle()
    expect(labels(store)).toEqual(['d'])
  })

  it('is gone once the song plays, and goes with a removed entry', async () => {
    const { store, audio } = setup(fourSongs())
    await store.getState().init()
    await store.getState().playList(['a'], 0)
    store.getState().addToQueue(['b', 'c'])
    expect(labels(store)).toEqual(['b', 'c'])
    audio.emit('ended')
    await flush()
    expect(current(store)).toBe('b')
    expect(store.getState().added).toEqual([false, false, true])
    store.getState().removeFromQueue(2)
    expect(store.getState().added).toEqual([false, false])
  })

  it('added to an empty queue, the first song becomes current without a label', () => {
    const { store } = setup(fourSongs())
    store.getState().addToQueue(['a', 'b'])
    expect(store.getState().added).toEqual([false, true])
  })

  it('is restored with the session, also for sessions saved without labels', async () => {
    const first = setup(fourSongs())
    await first.store.getState().init()
    await first.store.getState().playList(['a', 'b'], 0)
    first.store.getState().playNext(['d'])
    const next = setup(fourSongs(), Object.fromEntries(first.settings))
    await next.store.getState().init()
    expect(next.store.getState().queue).toEqual(['a', 'd', 'b'])
    expect(next.store.getState().added).toEqual([false, true, false])

    const old = setup(fourSongs(), { session: { list: ['a', 'b'], positions: [0, 1], index: 0 } })
    await old.store.getState().init()
    expect(old.store.getState().added).toEqual([false, false])
  })
})
