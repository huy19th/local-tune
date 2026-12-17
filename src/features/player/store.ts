import { createStore } from 'zustand/vanilla'
import { keepSongsInLibrary, parseSession, type SavedSession } from './session'

/** The parts of HTMLAudioElement the player uses. */
export interface AudioLike {
  src: string
  currentTime: number
  readonly duration: number
  volume: number
  playbackRate: number
  defaultPlaybackRate: number
  /** Whether a speed change keeps the pitch (REQ-AUD-002 turns it off). */
  preservesPitch?: boolean
  readonly paused: boolean
  play(): Promise<void>
  pause(): void
  addEventListener(type: 'timeupdate' | 'durationchange' | 'ended' | 'error' | 'play' | 'pause', listener: () => void): void
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused'

/** `all` loops the queue, `one` loops the current song (REQ-PLAY-004). */
export type LoopMode = 'off' | 'all' | 'one'

const LOOP_MODES: readonly LoopMode[] = ['off', 'all', 'one']

/** The speeds the user can choose from (REQ-PLAY-012). */
export const PLAYBACK_SPEEDS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2]

/** Minutes until playback pauses, or `song` to stop when the current song ends (REQ-PLAY-013). */
export type SleepChoice = number | 'song'

/** The times the user can choose from (REQ-PLAY-013). */
export const SLEEP_MINUTES: readonly number[] = [15, 30, 45, 60, 90]

export interface PlayerState {
  /** Song IDs in play order. */
  queue: string[]
  /** Position of the current song in `queue`; -1 when nothing has been played. */
  index: number
  /**
   * For each queue position, whether the song was added with Play next or Add to queue and hasn't played yet
   * (REQ-PLAY-015).
   */
  added: boolean[]
  status: PlayerStatus
  currentTime: number
  duration: number
  volume: number
  error: string | null
  queueOpen: boolean
  /** When on, `queue` holds the list in a random order (REQ-PLAY-003). */
  shuffle: boolean
  loop: LoopMode
  speed: number
  /**
   * The speed a sound effect sets instead of `speed`, with the pitch following it (REQ-AUD-002); null when none does.
   * The user's own `speed` comes back when it is cleared.
   */
  speedOverride: number | null
  /** What the sleep timer was set to; null when it is off. */
  sleepTimer: SleepChoice | null
  /** Time left on a timed sleep timer. */
  sleepSecondsLeft: number

  /**
   * Restores the saved volume, shuffle, loop, speed and listening session, and starts listening to the audio element.
   * Call once.
   */
  init(): Promise<void>
  /** Replaces the queue with `songIds` and plays from `start` (REQ-PLAY-002). Call from a click. */
  playList(songIds: string[], start: number): Promise<void>
  /**
   * Adds `songIds` to the end of the queue without interrupting playback (REQ-PLAY-005). With nothing queued
   * yet, the first added song becomes the current one, paused, so Play starts it.
   */
  addToQueue(songIds: readonly string[]): void
  /**
   * Puts `songIds` right after the current song without interrupting playback (REQ-PLAY-006); with nothing
   * queued yet, the same as `addToQueue`.
   */
  playNext(songIds: readonly string[]): void
  /** Moves the queue entry at `from` to `to`; the current song keeps playing (REQ-PLAY-007). */
  moveInQueue(from: number, to: number): void
  /**
   * Takes the queue entry at `at` out of the queue (REQ-PLAY-008). Removing the current song moves on to the song
   * after it, playing if the removed one was. Call from a click.
   */
  removeFromQueue(at: number): void
  /** Plays the song at `index` in the current queue. Call from a click. */
  jumpTo(index: number): Promise<void>
  togglePlay(): void
  next(): Promise<void>
  previous(): Promise<void>
  seek(seconds: number): void
  /**
   * Ends the current song as if it had played to its end (REQ-PLAY-010), for a paused song: seeking a paused audio
   * element to its end doesn't reliably fire `ended`. Call from a click or key press.
   */
  endSong(): void
  setVolume(volume: number): void
  toggleQueue(): void
  dismissError(): void
  toggleShuffle(): void
  /** Cycles off → loop list → loop one song → off. */
  cycleLoop(): void
  /** Applies at once and stays for every song (REQ-PLAY-012). */
  setSpeed(speed: number): void
  /** Sets or clears the effect's speed (REQ-AUD-002). Not saved: the effect setting is. */
  setSpeedOverride(rate: number | null): void
  /** Starts the sleep timer, replacing a running one, or turns it off with null (REQ-PLAY-013). */
  setSleepTimer(choice: SleepChoice | null): void
  /**
   * Lets go of the song's file if it is the current one, so it can be rewritten (REQ-TAG-002): on Windows a file
   * that is being played can't be replaced. The song stays current with its position and play state; call
   * `reloadSong()` once the file is written (or the write failed) to carry on.
   */
  releaseSong(songId: string): void
  /**
   * Opens the song's file again if it is the current one, keeping the position and play state — after its
   * file was rewritten (REQ-TAG-001), the loaded copy can't be read any more.
   */
  reloadSong(songId: string): Promise<void>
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
  /** Which of `songIds` are in the library. */
  songsInLibrary(songIds: readonly string[]): Promise<ReadonlySet<string>>
  /** Calls `listener` when the page is being closed or reloaded. */
  onPageHide(listener: () => void): void
  /** Shows a short message to the user. */
  notify(message: string): void
  /** Random number in [0, 1) for shuffling; defaults to Math.random. */
  random?: () => number
}

const DEFAULT_VOLUME = 0.8
/** How far the song may play on before the saved position is updated (REQ-PLAY-009). */
const POSITION_SAVE_SECONDS = 5
const SLEEP_MESSAGE = 'Paused by the sleep timer'

function reasonOf(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotFoundError') return 'the file was moved or deleted'
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') return 'no permission to read its folder'
    if (err.name === 'NotSupportedError') return 'the file format is not supported'
  }
  return err instanceof Error ? err.message : String(err)
}

/** Positions 0..length-1 in a random order, with `first` (when it is one of them) kept at the front. */
function shuffledOrder(length: number, first: number, random: () => number): number[] {
  const rest = Array.from({ length }, (_, i) => i).filter((i) => i !== first)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  return first >= 0 && first < length ? [first, ...rest] : rest
}

/**
 * @requirement REQ-PLAY-001
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-003
 * @requirement REQ-PLAY-004
 * @requirement REQ-PLAY-005
 * @requirement REQ-PLAY-006
 * @requirement REQ-PLAY-009
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-012
 * @requirement REQ-PLAY-013
 * @requirement REQ-PLAY-015
 * @requirement REQ-TAG-001
 * @requirement REQ-TAG-002
 * @see docs/srs/03-playback.md
 * @see docs/srs/06-tags.md
 */
export function createPlayerStore(deps: PlayerDeps) {
  return createStore<PlayerState>()((set, get, api) => {
    const { audio } = deps
    const random = deps.random ?? Math.random
    let objectUrl: string | null = null
    /** Increases with every load, so results of an outdated load are ignored. */
    let loadToken = 0
    /** Songs that failed in a row; stops skipping once the whole queue has failed. */
    let failuresInARow = 0
    /** The list as it was given; `queue` is this list, shuffled when shuffle is on. */
    let listOrder: string[] = []
    /** For each queue position, the song's position in `listOrder`. */
    let positions: number[] = []
    /** For each position in `listOrder`, whether that song was added and hasn't played yet (REQ-PLAY-015). */
    let addedList: boolean[] = []
    /** The loaded file is not the current song's (it was removed from the queue): Play must load it first. */
    let stale = false
    /** Where the song being loaded starts, applied once its duration is known; null to start at 0:00. */
    let pendingStart: number | null = null
    let lastSavedTime = 0
    /** When a timed sleep timer runs out, by the clock: timers stop while the computer sleeps. */
    let sleepEndsAt = 0
    let sleepTick: ReturnType<typeof setInterval> | undefined
    /** The song whose file was let go for a tag write, and where it was (REQ-TAG-002); null otherwise. */
    let released: { songId: string; position: number } | null = null

    // With nothing queued this writes nothing, so a session that wasn't resumed stays saved (REQ-PLAY-009).
    const savePosition = () => {
      if (get().index < 0) return
      lastSavedTime = get().currentTime
      void deps.settings.set('sessionTime', lastSavedTime)
    }

    // Loading a file resets the rate to the default rate, so the default keeps the speed for the next song.
    // An effect's speed (REQ-AUD-002) wins over the user's and lets the pitch follow it.
    const applySpeed = () => {
      const { speed, speedOverride } = get()
      const rate = speedOverride ?? speed
      if ('preservesPitch' in audio) audio.preservesPitch = speedOverride === null
      audio.defaultPlaybackRate = rate
      audio.playbackRate = rate
    }

    const saveQueue = () => {
      const { queue, index } = get()
      const added = addedList.flatMap((on, i) => (on ? [i] : []))
      const session: SavedSession | null = queue.length > 0 ? { list: listOrder, positions, index, added } : null
      void deps.settings.set('session', session)
      savePosition()
    }

    /** The "Added" labels of the queue's positions, from `addedList`: call after the queue changes. */
    const publishAdded = () => set({ added: positions.map((p) => addedList[p] === true) })

    /** The song at queue position `index` became the current one: it is no longer just added (REQ-PLAY-015). */
    const markPlayed = (index: number) => {
      const p = positions[index]
      if (p === undefined || !addedList[p]) return
      addedList = addedList.map((on, i) => on && i !== p)
      publishAdded()
    }

    /** Sets the queue from `listOrder`, shuffled or not, with the song at list position `current` as the current one. */
    const arrange = (current: number) => {
      positions = get().shuffle ? shuffledOrder(listOrder.length, current, random) : listOrder.map((_, i) => i)
      set({ queue: positions.map((i) => listOrder[i]!), index: current < 0 ? -1 : positions.indexOf(current) })
      publishAdded()
    }

    /** The position after `index`, wrapping round when the queue loops; -1 when there is none. */
    const after = (index: number) => {
      const { queue, loop } = get()
      if (index < queue.length - 1) return index + 1
      return loop === 'all' ? 0 : -1
    }

    const stop = () => {
      audio.pause()
      audio.currentTime = 0
      set({ status: 'paused', currentTime: 0 })
      savePosition()
    }

    const clearSleepTimer = () => {
      clearInterval(sleepTick)
      set({ sleepTimer: null, sleepSecondsLeft: 0 })
    }

    // A timed sleep timer ran out. A song being loaded doesn't start, and Play loads it again.
    const pauseForSleep = () => {
      const { status } = get()
      clearSleepTimer()
      if (status !== 'playing' && status !== 'loading') return
      if (status === 'loading') {
        loadToken++
        stale = true
      }
      audio.pause()
      set({ status: 'paused' })
      deps.notify(SLEEP_MESSAGE)
    }

    const tickSleepTimer = () => {
      const left = Math.ceil((sleepEndsAt - Date.now()) / 1000)
      if (left > 0) set({ sleepSecondsLeft: left })
      else pauseForSleep()
    }

    // "After this song": the song at `index` ended, so the next one is chosen but doesn't start.
    const stopAfterSong = (index: number) => {
      clearSleepTimer()
      deps.notify(SLEEP_MESSAGE)
      const nextIndex = get().loop === 'one' ? -1 : after(index)
      if (nextIndex < 0) return stop()
      audio.pause()
      stale = true
      set({ index: nextIndex, status: 'paused', currentTime: 0, duration: 0 })
      markPlayed(nextIndex)
    }

    const fail =(index: number, token: number, err: unknown) => {
      if (token !== loadToken) return
      const { queue } = get()
      failuresInARow++
      set({ error: `Couldn't play “${deps.describe(queue[index]!)}”: ${reasonOf(err)}.` })
      const nextIndex = after(index)
      if (failuresInARow >= queue.length || nextIndex < 0) {
        set({ status: 'paused' })
        return
      }
      void load(nextIndex, false)
    }

    const load = async (index: number, fromClick: boolean, position = 0) => {
      const token = ++loadToken
      const songId = get().queue[index]
      if (songId === undefined) return
      released = null // another song was chosen while a file was being written
      stale = false
      pendingStart = position > 0 ? position : null
      set({ index, status: 'loading', currentTime: position, duration: 0 })
      markPlayed(index)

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
      added: [],
      status: 'idle',
      currentTime: 0,
      duration: 0,
      volume: DEFAULT_VOLUME,
      error: null,
      queueOpen: false,
      shuffle: false,
      loop: 'off',
      speed: 1,
      speedOverride: null,
      sleepTimer: null,
      sleepSecondsLeft: 0,

      async init() {
        const [saved, savedShuffle, savedLoop, savedSpeed, savedSession, savedTime] = await Promise.all(
          ['volume', 'shuffle', 'loop', 'playbackRate', 'session', 'sessionTime'].map((key) => deps.settings.get(key)),
        )
        const volume = typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : DEFAULT_VOLUME
        audio.volume = volume
        // REQ-PLAY-003, REQ-PLAY-004: shuffle and loop are remembered between sessions
        const loop = LOOP_MODES.find((mode) => mode === savedLoop) ?? 'off'
        // REQ-PLAY-012: the speed too; the audio element already starts at 1x.
        const speed = PLAYBACK_SPEEDS.find((s) => s === savedSpeed) ?? 1
        set({ volume, shuffle: savedShuffle === true, loop, speed })
        if (speed !== 1) applySpeed()

        // REQ-PLAY-009: the song comes back paused; its file is only opened when Play asks for its folder's access.
        const parsed = parseSession(savedSession)
        const session = parsed && keepSongsInLibrary(parsed, await deps.songsInLibrary(parsed.list))
        if (session) {
          const currentTime = typeof savedTime === 'number' && savedTime > 0 && Number.isFinite(savedTime) ? savedTime : 0
          listOrder = session.list
          positions = session.positions
          addedList = listOrder.map((_, i) => session.added.includes(i))
          lastSavedTime = currentTime
          set({
            queue: positions.map((i) => listOrder[i]!),
            index: session.index,
            status: 'paused',
            currentTime,
          })
          publishAdded()
        }

        api.subscribe((state, previous) => {
          if (state.queue === previous.queue && state.index === previous.index) return
          if (state.queue.length === 0 && previous.queue.length === 0) return
          saveQueue()
        })
        deps.onPageHide(savePosition)

        audio.addEventListener('timeupdate', () => {
          if (pendingStart !== null) return // the saved position isn't applied yet
          set({ currentTime: audio.currentTime })
          if (get().status !== 'loading' && Math.abs(audio.currentTime - lastSavedTime) >= POSITION_SAVE_SECONDS) savePosition()
        })
        audio.addEventListener('durationchange', () => {
          const duration = Number.isFinite(audio.duration) ? audio.duration : 0
          set({ duration })
          if (pendingStart === null || duration === 0) return
          // REQ-PLAY-009: past the end means the file changed, so start over.
          const start = pendingStart < duration ? pendingStart : 0
          pendingStart = null
          audio.currentTime = start
          set({ currentTime: start })
          savePosition()
        })
        audio.addEventListener('ended', () => {
          const { index, loop, status } = get()
          // The previous song ending while another one loads: the user already chose what plays next.
          if (status === 'loading') return
          if (get().sleepTimer === 'song') return stopAfterSong(index)
          if (loop === 'one') {
            // REQ-PLAY-004: play the same song again, from the file already loaded
            audio.currentTime = 0
            void audio.play().then(() => set({ status: 'playing' }), (err) => fail(index, loadToken, err))
            return
          }
          const nextIndex = after(index)
          if (nextIndex >= 0) void load(nextIndex, false)
          else stop() // REQ-PLAY-002: playback stops after the last song
        })
        // Decoding errors surface here rather than from play().
        audio.addEventListener('error', () => {
          if (released) return // emptied on purpose, see releaseSong()
          if (get().status === 'playing' || get().status === 'loading') {
            fail(get().index, loadToken, new DOMException('Could not decode the file', 'NotSupportedError'))
          }
        })
        // Keep in sync when something else pauses or resumes (e.g. media keys).
        audio.addEventListener('pause', () => {
          if (released) return // the song carries on once its file is written
          if (get().status === 'playing') set({ status: 'paused' })
          savePosition()
        })
        audio.addEventListener('play', () => get().status === 'paused' && set({ status: 'playing' }))
      },

      async playList(songIds, start) {
        failuresInARow = 0
        listOrder = [...songIds]
        addedList = songIds.map(() => false)
        arrange(start) // REQ-PLAY-003: when shuffled, the chosen song plays first
        set({ error: null })
        await load(get().index, true)
      },

      // Added songs go after everything already queued, shuffled or not; the current song keeps playing.
      addToQueue(songIds) {
        if (songIds.length === 0) return
        const { queue, index } = get()
        positions = [...positions, ...songIds.map((_, i) => listOrder.length + i)]
        listOrder = [...listOrder, ...songIds]
        addedList = [...addedList, ...songIds.map(() => true)]
        set({ queue: [...queue, ...songIds] })
        publishAdded()
        if (index < 0) {
          set({ index: 0, status: 'paused', currentTime: 0, duration: 0 })
          markPlayed(0)
        }
      },

      // Inserted after the current song in both the queue and the list order, so they stay next when shuffle
      // is turned off.
      playNext(songIds) {
        if (songIds.length === 0) return
        const { queue, index } = get()
        if (index < 0) return get().addToQueue(songIds)
        const at = positions[index]! + 1
        const shifted = positions.map((p) => (p >= at ? p + songIds.length : p))
        positions = [...shifted.slice(0, index + 1), ...songIds.map((_, i) => at + i), ...shifted.slice(index + 1)]
        listOrder = [...listOrder.slice(0, at), ...songIds, ...listOrder.slice(at)]
        addedList = [...addedList.slice(0, at), ...songIds.map(() => true), ...addedList.slice(at)]
        set({ queue: [...queue.slice(0, index + 1), ...songIds, ...queue.slice(index + 1)] })
        publishAdded()
      },

      // With shuffle off the queue is the list order, so the new order stays when shuffle is toggled; with shuffle
      // on, only the shuffled order changes.
      moveInQueue(from, to) {
        const { queue, index, shuffle } = get()
        if (from === to || from < 0 || to < 0 || from >= queue.length || to >= queue.length) return
        const move = <T>(items: readonly T[]) => {
          const moved = [...items]
          moved.splice(to, 0, ...moved.splice(from, 1))
          return moved
        }
        const reordered = move(queue)
        if (shuffle) positions = move(positions)
        else {
          // The list order becomes the queue's: the labels follow their songs.
          addedList = move(positions.map((p) => addedList[p] === true))
          listOrder = reordered
          positions = reordered.map((_, i) => i)
        }
        let newIndex = index
        if (index === from) newIndex = to
        else if (from < index && to >= index) newIndex = index - 1
        else if (from > index && to <= index) newIndex = index + 1
        set({ queue: reordered, index: newIndex })
        publishAdded()
      },

      removeFromQueue(at) {
        const { queue, index, status, loop } = get()
        if (at < 0 || at >= queue.length) return
        const listPosition = positions[at]!
        listOrder = listOrder.filter((_, i) => i !== listPosition)
        addedList = addedList.filter((_, i) => i !== listPosition)
        positions = positions.filter((_, i) => i !== at).map((p) => (p > listPosition ? p - 1 : p))
        publishAdded()
        const rest = queue.filter((_, i) => i !== at)
        if (at !== index) {
          set({ queue: rest, index: at < index ? index - 1 : index })
          return
        }

        // The current song: stop it (and any load of it), then move on.
        loadToken++
        failuresInARow = 0
        audio.pause()
        stale = true
        if (rest.length === 0) {
          set({ queue: [], index: -1, status: 'idle', currentTime: 0, duration: 0, error: null, queueOpen: false })
          return
        }
        const nextIndex = at < rest.length ? at : loop === 'all' ? 0 : -1
        set({ queue: rest, error: null })
        if ((status === 'playing' || status === 'loading') && nextIndex >= 0) {
          void load(nextIndex, true)
          return
        }
        set({ index: nextIndex >= 0 ? nextIndex : rest.length - 1, status: 'paused', currentTime: 0, duration: 0 })
      },

      async jumpTo(index) {
        failuresInARow = 0
        set({ error: null })
        await load(index, true)
      },

      togglePlay() {
        const { status, index } = get()
        if (index < 0) return
        if (released) {
          // The file is being written: only the state changes; reloadSong() plays or not accordingly.
          if (status === 'playing' || status === 'paused') set({ status: status === 'playing' ? 'paused' : 'playing' })
          return
        }
        if (status === 'playing') {
          audio.pause()
          set({ status: 'paused' })
        } else if (status === 'paused') {
          // A stopped or failed song has no source yet, and a removed one left another song's: load it.
          // A restored song has no source either, and carries on from its position (REQ-PLAY-009).
          if (!audio.src || stale) void load(index, true, get().currentTime)
          else void audio.play().then(() => set({ status: 'playing' }), (err) => fail(index, loadToken, err))
        }
      },

      // Moves on even when looping one song: the user asked for another song.
      async next() {
        const { index } = get()
        if (index < 0) return
        const nextIndex = after(index)
        if (nextIndex >= 0) await get().jumpTo(nextIndex)
      },

      // Always goes back one song, however far into the current one (user request 2026-10-13);
      // the first song in the queue restarts instead, unless the queue loops (then the last song plays).
      async previous() {
        const { index, queue, loop } = get()
        if (index < 0) return
        if (index > 0) await get().jumpTo(index - 1)
        else if (loop === 'all' && queue.length > 1) await get().jumpTo(queue.length - 1)
        else get().seek(0)
      },

      seek(seconds) {
        // The loaded file is another song's: Play starts the current song from `currentTime`.
        if (!stale) audio.currentTime = seconds
        if (pendingStart !== null) pendingStart = seconds
        set({ currentTime: seconds })
        savePosition() // REQ-PLAY-009
      },

      endSong() {
        const { index, loop } = get()
        if (index < 0) return
        if (get().sleepTimer === 'song') return stopAfterSong(index)
        if (loop === 'one') {
          get().seek(0)
          get().togglePlay()
          return
        }
        const nextIndex = after(index)
        if (nextIndex >= 0) void get().jumpTo(nextIndex)
        else stop()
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

      // The current song keeps playing; only the order of the other songs changes.
      toggleShuffle() {
        const shuffle = !get().shuffle
        const { index } = get()
        set({ shuffle })
        arrange(index >= 0 ? positions[index]! : -1)
        void deps.settings.set('shuffle', shuffle)
      },

      cycleLoop() {
        const loop = LOOP_MODES[(LOOP_MODES.indexOf(get().loop) + 1) % LOOP_MODES.length]!
        set({ loop })
        void deps.settings.set('loop', loop)
      },

      setSpeed(speed) {
        set({ speed })
        applySpeed()
        void deps.settings.set('playbackRate', speed)
      },

      setSpeedOverride(rate) {
        if (rate === get().speedOverride) return
        set({ speedOverride: rate })
        applySpeed()
      },

      setSleepTimer(choice) {
        clearSleepTimer()
        if (choice === null) return
        if (choice === 'song') {
          set({ sleepTimer: choice })
          return
        }
        sleepEndsAt = Date.now() + choice * 60_000
        set({ sleepTimer: choice, sleepSecondsLeft: choice * 60 })
        sleepTick = setInterval(tickSleepTimer, 1000)
      },

      releaseSong(songId) {
        const { queue, index, status } = get()
        if (index < 0 || queue[index] !== songId || !objectUrl || stale || (status !== 'playing' && status !== 'paused')) return
        loadToken++
        released = { songId, position: audio.currentTime }
        audio.pause()
        audio.src = ''
        deps.urls.revoke(objectUrl)
        objectUrl = null
      },

      async reloadSong(songId) {
        const held = released?.songId === songId ? released : null
        released = null
        const { queue, index, status } = get()
        // Not while a load runs: that one reads the new file anyway.
        if (index < 0 || queue[index] !== songId || (!held && !audio.src) || stale || (status !== 'playing' && status !== 'paused')) return
        const token = ++loadToken
        const position = held ? held.position : audio.currentTime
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
        audio.currentTime = position
        if (get().status !== 'playing') return
        try {
          await audio.play()
        } catch (err) {
          return fail(index, token, err)
        }
        if (token === loadToken) set({ status: 'playing' })
      },
    }
  })
}
