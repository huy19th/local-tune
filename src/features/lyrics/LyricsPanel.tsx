import { useEffect, useRef, useState } from 'react'
import { CloseIcon, LyricsIcon } from '../../ui/icons'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { audioElement, playerStore, useCurrentSong, usePlayer } from '../player/player'
import { openTagEditor } from '../tags/editor'
import { currentLineIndex, type LyricsLine } from './lrc'
import { toggleLyrics, useLyrics } from './store'
import './lyrics.css'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
/** How long auto-scroll waits after the user scrolls the panel by hand (ms). */
const MANUAL_SCROLL_PAUSE = 4000

/**
 * Opens or closes the lyrics panel; `onToggle` runs after (the phone sheet closes to show the panel).
 *
 * @requirement REQ-LYR-001
 * @see docs/srs/08-lyrics.md
 */
export function LyricsButton({ onToggle }: { onToggle?: () => void }) {
  const open = useLyrics((s) => s.open)
  return (
    <button
      type="button"
      className="icon-button"
      aria-label="Lyrics"
      aria-pressed={open}
      title="Lyrics"
      onClick={() => {
        toggleLyrics()
        onToggle?.()
      }}
    >
      <LyricsIcon />
    </button>
  )
}

/**
 * The lyrics of the song that is playing, in a panel in the queue panel's place. Timed lyrics highlight the line
 * being sung and keep it near the middle; clicking a line seeks to it.
 *
 * @requirement REQ-LYR-001
 * @requirement REQ-LYR-002
 * @see docs/srs/08-lyrics.md
 */
export function LyricsPanel() {
  const open = useLyrics((s) => s.open)
  const status = useLyrics((s) => s.status)
  const lyrics = useLyrics((s) => s.lyrics)
  const song = useCurrentSong()

  return (
    <aside className={open ? 'lyrics-panel is-open' : 'lyrics-panel'} aria-label="Lyrics">
      <div className="queue-header">
        <h2>Lyrics</h2>
        <button type="button" className="icon-button" aria-label="Close lyrics" title="Close lyrics" onClick={() => toggleLyrics(false)}>
          <CloseIcon size={20} />
        </button>
      </div>
      {open && (
        <div className="lyrics-body">
          {!song ? (
            <p className="lyrics-message muted">Nothing playing</p>
          ) : status === 'loading' || status === 'idle' ? (
            <p className="lyrics-message muted">Loading lyrics…</p>
          ) : status === 'ready' && lyrics ? (
            lyrics.timed ? (
              <TimedLyrics lines={lyrics.lines} />
            ) : (
              <div className="lyrics-scroll lyrics-plain" data-testid="lyrics-plain">
                {lyrics.lines.map((line, i) => (
                  <p key={i}>{line.text || ' '}</p>
                ))}
              </div>
            )
          ) : (
            <div className="lyrics-message">
              <p className="muted">{status === 'error' ? "Couldn't read the lyrics." : 'No lyrics found'}</p>
              <button type="button" onClick={() => void openTagEditor(song)}>
                Add lyrics
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}

/** Timed lyrics: the line being sung is highlighted and kept in view while the song plays. */
function TimedLyrics({ lines }: { lines: readonly LyricsLine[] }) {
  const [current, setCurrent] = useState(() => currentLineIndex(lines, audioElement.currentTime))
  const playing = usePlayer((s) => s.status === 'playing')
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const scrollRef = useRef<HTMLOListElement>(null)
  const manualUntil = useRef(0)

  // Follow the song: every frame while it plays, and on seeks while paused.
  useEffect(() => {
    const update = () => setCurrent(currentLineIndex(lines, audioElement.currentTime))
    update()
    audioElement.addEventListener('seeked', update)
    audioElement.addEventListener('timeupdate', update)
    let frame = 0
    if (playing) {
      const tick = () => {
        update()
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    return () => {
      cancelAnimationFrame(frame)
      audioElement.removeEventListener('seeked', update)
      audioElement.removeEventListener('timeupdate', update)
    }
  }, [lines, playing])

  // Keep the current line near the middle, unless the user has just scrolled by hand.
  useEffect(() => {
    const list = scrollRef.current
    const line = list?.children[Math.max(0, current)] as HTMLElement | undefined
    if (!list || !line || Date.now() < manualUntil.current) return
    const top = line.offsetTop - list.clientHeight / 2 + line.offsetHeight / 2
    list.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [current, reducedMotion])

  const scrolledByHand = () => {
    manualUntil.current = Date.now() + MANUAL_SCROLL_PAUSE
  }

  return (
    <ol
      ref={scrollRef}
      className="lyrics-scroll lyrics-timed"
      data-testid="lyrics-timed"
      onWheel={scrolledByHand}
      onTouchMove={scrolledByHand}
    >
      {lines.map((line, i) => (
        <li key={i} className={i === current ? 'is-current' : undefined} aria-current={i === current ? 'true' : undefined}>
          <button type="button" onClick={() => playerStore.getState().seek(line.time ?? 0)}>
            {line.text || '♪'}
          </button>
        </li>
      ))}
    </ol>
  )
}
