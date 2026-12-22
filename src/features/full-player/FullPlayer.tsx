import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { navigationStore, type Route } from '../../app/navigation'
import { usePreference } from '../../app/preferences'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { ChevronDownIcon, CoverIcon, LyricsIcon, VisualizerIcon } from '../../ui/icons'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { ACCENT_FROM_COVER } from '../accent/coverAccent'
import { useHeaderTint } from '../accent/headerTint'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { artistKeyOf } from '../library/grouping'
import { LyricsContent } from '../lyrics/LyricsPanel'
import { PlayerExtras, SeekBar, TransportButtons, VolumeControl } from '../player/controls'
import { useCloseOnBack } from '../player/useCloseOnBack'
import { useCurrentSong } from '../player/player'
import { FullVisualizer } from '../visualizer/FullVisualizer'
import { closeFullPlayer, setFullPlayerView, useFullPlayer, type FullPlayerView } from './store'
import './fullPlayer.css'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const VIEWS: { view: FullPlayerView; label: string; icon: ReactNode }[] = [
  { view: 'cover', label: 'Cover', icon: <CoverIcon /> },
  { view: 'lyrics', label: 'Lyrics', icon: <LyricsIcon /> },
  { view: 'visualizer', label: 'Visualizer', icon: <VisualizerIcon /> },
]

/**
 * The full-screen player, open while `fullPlayerStore.open`.
 *
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
export function FullPlayer() {
  const open = useFullPlayer((s) => s.open)
  // Here, where it is mounted before the player opens: StrictMode runs a new component's effects twice, and the
  // second run's history.back() would close it at once.
  useCloseOnBack(open, closeFullPlayer)
  return open ? <FullPlayerDialog /> : null
}

/**
 * A modal dialog over the whole window, player bar included, that slides up from the bottom and back down when it
 * closes (no motion with reduced motion). At the top: a close button (chevron down) and the three views — Cover,
 * Lyrics, Visualizer. At the bottom: the song (artists and album open their pages), its favorite toggle, the seek bar,
 * the transport buttons, the extra buttons chosen in Settings (REQ-UI-025; Lyrics is a view here), Queue and volume.
 * Closed by the chevron, Escape or the browser's Back button. The background is the theme's surface, tinted with the
 * cover's color while "Accent from cover art" is on (`headerTint()`, readable for the main and muted text).
 *
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
function FullPlayerDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const view = useFullPlayer((s) => s.view)
  const song = useCurrentSong()
  const [accentFromCover] = usePreference(ACCENT_FROM_COVER)
  const tint = useHeaderTint(accentFromCover ? song?.coverId : undefined)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const [closing, setClosing] = useState(false)

  // Slides down first, then unmounts; at once with reduced motion (no animation, so no animationend).
  const close = () => (reducedMotion ? closeFullPlayer() : setClosing(true))

  useEffect(() => {
    const dialog = ref.current
    // jsdom has no showModal().
    if (dialog && !dialog.open) dialog.showModal?.()
    return () => dialog?.close?.()
  }, [])

  /** Opens a page under the player, then closes it. */
  const go = (route: Route) => {
    navigationStore.getState().open(route)
    closeFullPlayer()
  }

  return (
    <dialog
      ref={ref}
      className={closing ? 'full-player is-closing' : 'full-player'}
      aria-label="Now playing"
      style={tint ? ({ '--full-player-bg': tint } as CSSProperties) : undefined}
      data-tint={tint ?? undefined}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onAnimationEnd={(e) => e.target === e.currentTarget && closing && closeFullPlayer()}
    >
      <div className="full-player-top">
        <button type="button" className="icon-button" aria-label="Close player" title="Close" onClick={close}>
          <ChevronDownIcon />
        </button>
        <div className="full-player-views" role="group" aria-label="View">
          {VIEWS.map(({ view: v, label, icon }) => (
            <button
              key={v}
              type="button"
              className="icon-button toggle"
              aria-label={label}
              aria-pressed={view === v}
              title={label}
              onClick={() => setFullPlayerView(v)}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      <div className={`full-player-stage full-player-${view}`}>
        {view === 'cover' && <Cover coverId={song?.coverId} size={640} />}
        {view === 'lyrics' && <LyricsContent large />}
        {view === 'visualizer' && <FullVisualizer coverId={song?.coverId} />}
      </div>

      <div className="full-player-bottom">
        <div className="full-player-song">
          {song ? <SongNames song={song} go={go} /> : <span className="muted">Nothing playing</span>}
          {song && <FavoriteButton songId={song.id} title={song.title} />}
        </div>
        <div className="full-player-transport">
          <TransportButtons />
          <SeekBar />
        </div>
        <div className="full-player-extras">
          <PlayerExtras lyrics={false} onQueue={closeFullPlayer} />
          <VolumeControl />
        </div>
      </div>
    </dialog>
  )
}

function SongNames({ song, go }: { song: SongRecord; go: (route: Route) => void }) {
  const artists = song.artists ?? [song.artist]
  return (
    <span className="full-player-text">
      <span className="full-player-title" data-testid="full-player-title">
        {song.title}
      </span>
      <span className="full-player-meta">
        {artists.map((artist, i) => (
          <span key={artist}>
            {i > 0 && ', '}
            <button type="button" className="link-button" onClick={() => go({ view: 'Artists', artistKey: artistKeyOf(artist) })}>
              {artist}
            </button>
          </span>
        ))}
        {song.album && (
          <>
            {' · '}
            <button type="button" className="link-button" onClick={() => go({ view: 'Albums', albumKey: song.albumKey })}>
              {song.album}
            </button>
          </>
        )}
      </span>
    </span>
  )
}
