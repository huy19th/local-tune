import { createStore } from 'zustand/vanilla'

/** The parts of HTMLAudioElement the player uses. */
export interface AudioLike {
  src: string
  currentTime: number
  readonly duration: number
  volume: number
  readonly paused: boolean
  play(): Promise<void>
  pause(): void
  addEventListener(type: 'timeupdate' | 'durationchange' | 'ended' | 'error' | 'play' | 'pause', listener: () => void): void
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused'

export interface PlayerState {
  /** Song IDs in play order. */
  queue: string[]
  /** Position of the current song in `queue`; -1 when nothing has been played. */
  index: number
  status: PlayerStatus
  currentTime: number
  duration: number
  volume: number
  error: string | null
  queueOpen: boolean

  /** Restores the saved volume and starts listening to the audio element. Call once. */
  init(): Promise<void>
  /** Replaces the queue with `songIds` and plays from `start` (REQ-PLAY-002). Call from a click. */
  playList(songIds: string[], start: number): Promise<void>
  /** Plays the song at `index` in the current queue. Call from a click. */
  jumpTo(index: number): Promise<void>
  togglePlay(): void
  next(): Promise<void>
  previous(): Promise<void>
  seek(seconds: number): void
  setVolume(volume: number): void
  toggleQueue(): void
  dismissError(): void
}

export interface PlayerDeps {
  audio: AudioLike
  /** Reads the song's file. Throws (NotFoundError, NotAllowedError…) when it can't. */
  loadFile(songId: string): Promise<File>
  /** Makes sure the song's folder is readable, asking the user if needed. Only call during a click. */
  ensureAccess(songId: string): Promise<boolean>
  /** Display name for error messages. */
  describe(songId: string): string
  urls: { create(file: File): string; revoke(url: string): void }
  settings: { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void> }
}

const DEFAULT_VOLUME = 0.8

function reasonOf(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotFoundError') return 'the file was moved or deleted'
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') return 'no permission to read its folder'
    if (err.name === 'NotSupportedError') return 'the file format is not supported'
  }
  return err instanceof Error ? err.message : String(err)
}

/**
 * @requirement REQ-PLAY-001
 * @requirement REQ-PLAY-002
 * @see docs/srs/03-playback.md
 */
export function createPlayerStore(deps: PlayerDeps) {
  return createStore<PlayerState>()((set, get) => {
    const { audio } = deps
    let objectUrl: string | null = null
    /** Increases with every load, so results of an outdated load are ignored. */
    let loadToken = 0
    /** Songs that failed in a row; stops skipping once the whole queue has failed. */
    let failuresInARow = 0

    const stop = () => {
      audio.pause()
      audio.currentTime = 0
      set({ status: 'paused', currentTime: 0 })
    }

    const fail = (index: number, token: number, err: unknown) => {
      if (token !== loadToken) return
      const { queue } = get()
      failuresInARow++
      set({ error: `Couldn't play “${deps.describe(queue[index]!)}”: ${reasonOf(err)}.` })
      if (failuresInARow >= queue.length || index >= queue.length - 1) {
        set({ status: 'paused' })
        return
      }
      void load(index + 1, false)
    }

    const load = async (index: number, fromClick: boolean) => {
      const token = ++loadToken
      const songId = get().queue[index]
      if (songId === undefined) return
      set({ index, status: 'loading', currentTime: 0, duration: 0 })

      if (fromClick && !(await deps.ensureAccess(songId))) {
        if (token !== loadToken) return
        set({ status: 'paused', error: `“${deps.describe(songId)}” is in a folder Local Tune needs access to.` })
        return
      }

      let file: File
      try {
        file = await deps.loadFile(songId)
      } catch (err) {
        return fail(index, token, err)
      }
      if (token !== loadToken) return

      if (objectUrl) deps.urls.revoke(objectUrl)
      objectUrl = deps.urls.create(file)
      audio.src = objectUrl
      try {
        await audio.play()
      } catch (err) {
        return fail(index, token, err)
      }
      if (token !== loadToken) return
      failuresInARow = 0
      set({ status: 'playing' })
    }

    return {
      queue: [],
      index: -1,
      status: 'idle',
      currentTime: 0,
      duration: 0,
      volume: DEFAULT_VOLUME,
      error: null,
      queueOpen: false,

      async init() {
        const saved = await deps.settings.get('volume')
        const volume = typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : DEFAULT_VOLUME
        audio.volume = volume
        set({ volume })

        audio.addEventListener('timeupdate', () => set({ currentTime: audio.currentTime }))
        audio.addEventListener('durationchange', () =>
          set({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 }),
        )
        audio.addEventListener('ended', () => {
          const { index, queue } = get()
          if (index < queue.length - 1) void load(index + 1, false)
          else stop() // REQ-PLAY-002: playback stops after the last song
        })
        // Decoding errors surface here rather than from play().
        audio.addEventListener('error', () => {
          if (get().status === 'playing' || get().status === 'loading') {
            fail(get().index, loadToken, new DOMException('Could not decode the file', 'NotSupportedError'))
          }
        })
        // Keep in sync when something else pauses or resumes (e.g. media keys).
        audio.addEventListener('pause', () => get().status === 'playing' && set({ status: 'paused' }))
        audio.addEventListener('play', () => get().status === 'paused' && set({ status: 'playing' }))
      },

      async playList(songIds, start) {
        failuresInARow = 0
        set({ queue: [...songIds], error: null })
        await load(start, true)
      },

      async jumpTo(index) {
        failuresInARow = 0
        set({ error: null })
        await load(index, true)
      },

      togglePlay() {
        const { status, index } = get()
        if (index < 0) return
        if (status === 'playing') {
          audio.pause()
          set({ status: 'paused' })
        } else if (status === 'paused') {
          // A stopped or failed song has no source yet: load it again.
          if (!audio.src) void load(index, true)
          else void audio.play().then(() => set({ status: 'playing' }), (err) => fail(index, loadToken, err))
        }
      },

      async next() {
        const { index, queue } = get()
        if (index < queue.length - 1) await get().jumpTo(index + 1)
      },

      // Always goes back one song, however far into the current one (user request 2026-10-13);
      // only the first song in the queue restarts instead.
      async previous() {
        const { index } = get()
        if (index < 0) return
        if (index === 0) {
          get().seek(0)
          return
        }
        await get().jumpTo(index - 1)
      },

      seek(seconds) {
        audio.currentTime = seconds
        set({ currentTime: seconds })
      },

      setVolume(volume) {
        const clamped = Math.min(1, Math.max(0, volume))
        audio.volume = clamped
        set({ volume: clamped })
        void deps.settings.set('volume', clamped) // REQ-PLAY-001: remembered between sessions
      },

      toggleQueue() {
        set({ queueOpen: !get().queueOpen })
      },

      dismissError() {
        set({ error: null })
      },
    }
  })
}
