import type { StoreApi } from 'zustand/vanilla'
import type { PlayerState } from './store'

/** What the operating system's media controls show about a song. */
export interface MediaSongInfo {
  title: string
  artist: string
  album: string
  coverId?: string
}

export interface MediaSessionDeps {
  session: Pick<MediaSession, 'metadata' | 'playbackState' | 'setActionHandler' | 'setPositionState'>
  createMetadata(init: MediaMetadataInit): MediaMetadata
  /** The song's details, or undefined while the library doesn't know it. */
  song(songId: string): MediaSongInfo | undefined
  /** Calls `listener` when songs' details may have changed (library loaded, tags edited). */
  onSongsChange(listener: () => void): void
  /** The cached cover image, if there is one. */
  loadCover(coverId: string): Promise<Blob | undefined>
  urls: { create(blob: Blob): string; revoke(url: string): void }
  /** Shown for a song without cover art. */
  appIcon: MediaImage
  /** The current song's duration in seconds; 0 while unknown. */
  duration(): number
  /** Milliseconds; defaults to Date.now. */
  now?: () => number
}

/**
 * How far the position of a playing song may drift from what was reported before it is reported again; time updates
 * come every quarter of a second or so, close to what the operating system works out.
 */
const DRIFT_SECONDS = 0.5

/**
 * Shows the current song in the operating system's media controls and lets its media keys drive the player, through
 * the Media Session API. Media keys go through the same player actions as the player's buttons.
 *
 * @requirement REQ-PLAY-014
 * @see docs/srs/03-playback.md
 */
export function connectMediaSession(player: StoreApi<PlayerState>, deps: MediaSessionDeps) {
  const { session } = deps
  const now = deps.now ?? Date.now

  /** What the metadata shows, as a key, so it is only rebuilt when something in it changes. */
  let shownKey: string | null = null
  let artworkUrl: string | null = null
  /** Increases with every metadata change, so a cover that loads too late is ignored. */
  let coverToken = 0
  let reported: { position: number; duration: number; rate: number; playing: boolean; at: number } | null = null

  const currentSongId = () => {
    const { queue, index } = player.getState()
    return index >= 0 ? queue[index] : undefined
  }

  const revokeArtwork = () => {
    if (artworkUrl) deps.urls.revoke(artworkUrl)
    artworkUrl = null
  }

  const updateMetadata = () => {
    const songId = currentSongId()
    const song = songId === undefined ? undefined : deps.song(songId)
    const key = songId === undefined ? null : JSON.stringify([songId, song?.title, song?.artist, song?.album, song?.coverId])
    if (key === shownKey) return
    shownKey = key
    const token = ++coverToken
    revokeArtwork()
    if (songId === undefined) {
      session.metadata = null
      return
    }
    const info = { title: song?.title ?? '', artist: song?.artist ?? '', album: song?.album ?? '' }
    // The title shows at once; the cover follows once it is read from the cache.
    session.metadata = deps.createMetadata({ ...info, artwork: song?.coverId ? [] : [deps.appIcon] })
    if (!song?.coverId) return
    void deps.loadCover(song.coverId).then(
      (blob) => {
        if (token !== coverToken) return
        let artwork = deps.appIcon
        if (blob) {
          artworkUrl = deps.urls.create(blob)
          artwork = blob.type ? { src: artworkUrl, type: blob.type } : { src: artworkUrl }
        }
        session.metadata = deps.createMetadata({ ...info, artwork: [artwork] })
      },
      () => {
        if (token === coverToken) session.metadata = deps.createMetadata({ ...info, artwork: [deps.appIcon] })
      },
    )
  }

  const setPositionState = (state?: MediaPositionState) => {
    try {
      session.setPositionState(state)
    } catch {
      // An invalid state (e.g. a position past a duration that just changed) is skipped; the next update fixes it.
    }
  }

  // The operating system moves the position on by itself from the rate, so it is only reported again when something
  // else changes it: a seek, a pause, another song, the speed. A paused song's position only moves by a seek.
  const updatePosition = () => {
    const { index, status, currentTime, speed } = player.getState()
    const duration = index >= 0 ? deps.duration() : 0
    if (!duration) {
      if (reported) setPositionState()
      reported = null
      return
    }
    const position = Math.min(Math.max(0, currentTime), duration)
    const playing = status === 'playing'
    if (reported && reported.duration === duration && reported.rate === speed && reported.playing === playing) {
      const expected = reported.position + (playing ? ((now() - reported.at) / 1000) * speed : 0)
      const drift = Math.abs(Math.min(expected, duration) - position)
      if (playing ? drift < DRIFT_SECONDS : drift === 0) return
    }
    setPositionState({ duration, playbackRate: speed, position })
    reported = { position, duration, rate: speed, playing, at: now() }
  }

  const updatePlaybackState = () => {
    const { index, status } = player.getState()
    // A song being loaded is about to play.
    const state: MediaSessionPlaybackState =
      index < 0 || status === 'idle' ? 'none' : status === 'paused' ? 'paused' : 'playing'
    if (session.playbackState !== state) session.playbackState = state
  }

  const update = () => {
    updateMetadata()
    updatePlaybackState()
    updatePosition()
  }

  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    // As the Play/Pause button, so a folder without access is asked for (REQ-SRC-003).
    [
      'play',
      () => {
        if (player.getState().status !== 'playing') player.getState().togglePlay()
      },
    ],
    [
      'pause',
      () => {
        if (player.getState().status === 'playing') player.getState().togglePlay()
      },
    ],
    ['previoustrack', () => void player.getState().previous()],
    ['nexttrack', () => void player.getState().next()],
    [
      'seekto',
      (details) => {
        const duration = deps.duration()
        if (details.seekTime === undefined || player.getState().index < 0 || !duration) return
        player.getState().seek(Math.min(duration, Math.max(0, details.seekTime)))
      },
    ],
  ]
  for (const [action, handler] of handlers) {
    try {
      session.setActionHandler(action, handler)
    } catch {
      // The browser doesn't support this action.
    }
  }

  player.subscribe(update)
  deps.onSongsChange(update)
  update()
}
