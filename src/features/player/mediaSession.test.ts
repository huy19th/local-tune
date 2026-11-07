import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectMediaSession, type MediaSessionDeps, type MediaSongInfo } from './mediaSession'
import { createPlayerStore, type AudioLike } from './store'

function fakeAudio() {
  const listeners = new Map<string, (() => void)[]>()
  const audio = {
    src: '',
    currentTime: 0,
    duration: NaN,
    volume: 1,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    paused: true,
    async play() {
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

function fakeSession() {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler>()
  const session = {
    metadata: null as MediaMetadata | null,
    playbackState: 'none' as MediaSessionPlaybackState,
    positions: [] as (MediaPositionState | undefined)[],
    setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
      if (handler) handlers.set(action, handler)
      else handlers.delete(action)
    },
    setPositionState(state?: MediaPositionState) {
      session.positions.push(state)
    },
    /** Invokes a handler, as the operating system's controls do. */
    action(action: MediaSessionAction, details: Partial<MediaSessionActionDetails> = {}) {
      handlers.get(action)!({ action, ...details })
    },
    handlers,
  }
  return session
}

const APP_ICON: MediaImage = { src: 'http://app/favicon.svg', type: 'image/svg+xml', sizes: 'any' }

function setup(options: { noAccess?: string[] } = {}) {
  const audio = fakeAudio()
  const session = fakeSession()
  const songs = new Map<string, MediaSongInfo & { duration: number }>([
    ['a', { title: 'A', artist: 'Artist A', album: 'Album A', coverId: 'cover-a', duration: 100 }],
    ['b', { title: 'B', artist: 'Artist B', album: 'Album B', duration: 200 }],
    ['c', { title: 'C', artist: 'Artist C', album: 'Album C', coverId: 'cover-c', duration: 300 }],
  ])
  const covers = new Map([
    ['cover-a', new Blob(['a'], { type: 'image/jpeg' })],
    ['cover-c', new Blob(['c'], { type: 'image/png' })],
  ])
  const noAccess = new Set(options.noAccess)
  const log = { created: [] as string[], revoked: [] as string[], accessRequests: [] as string[] }
  let urlCount = 0
  const songListeners: (() => void)[] = []

  const player = createPlayerStore({
    audio: audio as AudioLike,
    loadFile: async (id) => new File(['x'], `${id}.mp3`),
    async ensureAccess(id) {
      log.accessRequests.push(id)
      noAccess.delete(id)
      return true
    },
    describe: (id) => id,
    urls: { create: (file) => `blob:audio:${file.name}`, revoke: () => {} },
    settings: { get: async () => undefined, set: async () => {} },
    songsInLibrary: async (ids) => new Set(ids),
    onPageHide: () => {},
    notify: () => {},
  })
  const deps: MediaSessionDeps = {
    session,
    createMetadata: (init) => ({ ...init }) as MediaMetadata,
    song: (id) => songs.get(id),
    onSongsChange: (listener) => void songListeners.push(listener),
    loadCover: async (id) => covers.get(id),
    urls: {
      create: () => {
        const url = `blob:cover:${++urlCount}`
        log.created.push(url)
        return url
      },
      revoke: (url) => void log.revoked.push(url),
    },
    appIcon: APP_ICON,
    duration: () => {
      const { index, queue, duration } = player.getState()
      return index < 0 ? 0 : duration || songs.get(queue[index]!)!.duration
    },
  }
  connectMediaSession(player, deps)
  const editSong = (id: string, changes: Partial<MediaSongInfo>) => {
    songs.set(id, { ...songs.get(id)!, ...changes })
    songListeners.forEach((listener) => listener())
  }
  return { player, audio, session, log, editSong }
}

const flush = () => new Promise((r) => setTimeout(r, 0))
const current = (player: ReturnType<typeof setup>['player']) => player.getState().queue[player.getState().index]

afterEach(() => {
  vi.useRealTimers()
})

describe('REQ-PLAY-014: OS media keys and Media Session', () => {
  describe('metadata', () => {
    it("shows the song's title, artist, album and cover art", async () => {
      const { player, session, log } = setup()
      await player.getState().init()
      await player.getState().playList(['a', 'b'], 0)
      await flush()
      expect(session.metadata).toEqual({ title: 'A', artist: 'Artist A', album: 'Album A', artwork: [{ src: 'blob:cover:1', type: 'image/jpeg' }] })
      expect(log.created).toEqual(['blob:cover:1'])
    })

    it('shows the app icon for a song without cover art', async () => {
      const { player, session } = setup()
      await player.getState().init()
      await player.getState().playList(['b'], 0)
      await flush()
      expect(session.metadata).toEqual({ title: 'B', artist: 'Artist B', album: 'Album B', artwork: [APP_ICON] })
    })

    it('updates when another song becomes current, revoking the previous cover', async () => {
      const { player, session, log } = setup()
      await player.getState().init()
      await player.getState().playList(['a', 'b', 'c'], 0)
      await flush()
      await player.getState().next()
      expect(session.metadata).toMatchObject({ title: 'B', artwork: [APP_ICON] })
      expect(log.revoked).toEqual(['blob:cover:1'])
      await player.getState().next()
      await flush()
      expect(session.metadata).toMatchObject({ title: 'C', artwork: [{ src: 'blob:cover:2', type: 'image/png' }] })
    })

    it('ignores a cover that finishes loading after the song changed', async () => {
      const { player, session, log } = setup()
      await player.getState().init()
      void player.getState().playList(['a', 'b'], 0)
      await player.getState().next() // before A's cover has loaded
      await flush()
      expect(session.metadata).toMatchObject({ title: 'B', artwork: [APP_ICON] })
      expect(log.created).toEqual([])
    })

    it("follows edits of the current song's details", async () => {
      const { player, session, editSong } = setup()
      await player.getState().init()
      await player.getState().playList(['b'], 0)
      editSong('b', { title: 'B (edited)' })
      expect(session.metadata).toMatchObject({ title: 'B (edited)' })
    })

    it('is cleared when the queue is emptied', async () => {
      const { player, session, log } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      await flush()
      player.getState().removeFromQueue(0)
      expect(session.metadata).toBeNull()
      expect(session.playbackState).toBe('none')
      expect(session.positions.at(-1)).toBeUndefined()
      expect(log.revoked).toEqual(['blob:cover:1'])
    })
  })

  describe('actions', () => {
    it('registers play, pause, previous, next and seek to, but no 10-second skips', () => {
      const { session } = setup()
      expect([...session.handlers.keys()].sort()).toEqual(['nexttrack', 'pause', 'play', 'previoustrack', 'seekto'])
    })

    it('play and pause act as the Play/Pause button', async () => {
      const { player, session, audio } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      session.action('pause')
      expect(player.getState().status).toBe('paused')
      expect(audio.paused).toBe(true)
      session.action('pause') // already paused: stays paused
      expect(player.getState().status).toBe('paused')
      session.action('play')
      await flush()
      expect(player.getState().status).toBe('playing')
      session.action('play') // already playing: keeps playing
      expect(player.getState().status).toBe('playing')
    })

    it('play asks for folder access when needed (REQ-SRC-003)', async () => {
      const { player, session, log } = setup({ noAccess: ['a'] })
      await player.getState().init()
      player.getState().addToQueue(['a']) // current, paused, not loaded yet
      session.action('play')
      await flush()
      expect(log.accessRequests).toEqual(['a'])
      expect(player.getState().status).toBe('playing')
    })

    it('previous and next act as the buttons, following loop', async () => {
      const { player, session } = setup()
      await player.getState().init()
      await player.getState().playList(['a', 'b', 'c'], 0)
      session.action('nexttrack')
      await flush()
      expect(current(player)).toBe('b')
      session.action('previoustrack')
      await flush()
      expect(current(player)).toBe('a')

      // The first song restarts; the last song has no next one.
      player.getState().seek(30)
      session.action('previoustrack')
      expect(player.getState()).toMatchObject({ index: 0, currentTime: 0 })
      await player.getState().jumpTo(2)
      session.action('nexttrack')
      await flush()
      expect(current(player)).toBe('c')

      // Looping the list wraps round both ways.
      player.getState().cycleLoop()
      session.action('nexttrack')
      await flush()
      expect(current(player)).toBe('a')
      session.action('previoustrack')
      await flush()
      expect(current(player)).toBe('c')
    })

    it('next follows shuffle (REQ-PLAY-003)', async () => {
      const { player, session } = setup()
      await player.getState().init()
      player.getState().toggleShuffle()
      await player.getState().playList(['a', 'b', 'c'], 0)
      const order = player.getState().queue
      session.action('nexttrack')
      await flush()
      expect(current(player)).toBe(order[1])
    })

    it('seek to moves the position, within the song', async () => {
      const { player, session, audio } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      session.action('seekto', { seekTime: 42 })
      expect(audio.currentTime).toBe(42)
      expect(player.getState().currentTime).toBe(42)
      session.action('seekto', { seekTime: 1000 })
      expect(player.getState().currentTime).toBe(100)
      session.action('seekto', {})
      expect(player.getState().currentTime).toBe(100)
    })

    it('do nothing with nothing queued', async () => {
      const { player, session } = setup()
      await player.getState().init()
      for (const action of ['play', 'pause', 'nexttrack', 'previoustrack'] as const) session.action(action)
      session.action('seekto', { seekTime: 5 })
      await flush()
      expect(player.getState()).toMatchObject({ status: 'idle', index: -1, currentTime: 0 })
    })
  })

  describe('playback and position state', () => {
    it('shows playing or paused, and a pause from the sleep timer (REQ-PLAY-013)', async () => {
      vi.useFakeTimers()
      const { player, session } = setup()
      await player.getState().init()
      expect(session.playbackState).toBe('none')
      await player.getState().playList(['a'], 0)
      expect(session.playbackState).toBe('playing')
      player.getState().togglePlay()
      expect(session.playbackState).toBe('paused')
      player.getState().togglePlay()
      await vi.advanceTimersByTimeAsync(0)
      expect(session.playbackState).toBe('playing')

      player.getState().setSleepTimer(15)
      await vi.advanceTimersByTimeAsync(15 * 60_000 + 1000)
      expect(player.getState().status).toBe('paused')
      expect(session.playbackState).toBe('paused')
    })

    it('reports position and duration at the playback speed (REQ-PLAY-012)', async () => {
      const { player, session, audio } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      expect(session.positions.at(-1)).toEqual({ duration: 100, playbackRate: 1, position: 0 })

      audio.duration = 99.5
      audio.emit('durationchange')
      expect(session.positions.at(-1)).toEqual({ duration: 99.5, playbackRate: 1, position: 0 })

      player.getState().setSpeed(1.5)
      expect(session.positions.at(-1)).toEqual({ duration: 99.5, playbackRate: 1.5, position: 0 })

      player.getState().seek(50)
      expect(session.positions.at(-1)).toEqual({ duration: 99.5, playbackRate: 1.5, position: 50 })
    })

    it('is not reported again while the song plays on as expected, only when it drifts', async () => {
      let now = 0
      vi.spyOn(Date, 'now').mockImplementation(() => now)
      const { player, session, audio } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      const reports = session.positions.length

      for (let t = 1; t <= 10; t++) {
        now = t * 1000
        audio.currentTime = t
        audio.emit('timeupdate')
      }
      expect(session.positions.length).toBe(reports)

      // Playback stalled for a few seconds: the position no longer matches what the OS works out.
      now = 15_000
      audio.currentTime = 11
      audio.emit('timeupdate')
      expect(session.positions.at(-1)).toEqual({ duration: 100, playbackRate: 1, position: 11 })
      vi.restoreAllMocks()
    })

    it('reports the position again on pause, so the OS shows where it stopped', async () => {
      const { player, session, audio } = setup()
      await player.getState().init()
      await player.getState().playList(['a'], 0)
      audio.currentTime = 0.4
      audio.emit('timeupdate')
      player.getState().togglePlay()
      expect(session.positions.at(-1)).toEqual({ duration: 100, playbackRate: 1, position: 0.4 })
      // Paused, even a small seek is reported.
      player.getState().seek(0.6)
      expect(session.positions.at(-1)).toEqual({ duration: 100, playbackRate: 1, position: 0.6 })
    })
  })
})
