import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { usePreference } from '../../app/preferences'
import { CloseIcon, ExpandIcon, ShrinkIcon } from '../../ui/icons'
import { ACCENT_FROM_COVER } from '../accent/coverAccent'
import { useHeaderTint } from '../accent/headerTint'
import { useCurrentSong } from '../player/player'
import { LyricsContent } from './LyricsPanel'
import { setLyricsExpanded, useLyrics } from './store'

/**
 * The lyrics shown large, over the main area (the page under it stays as it was, scrolled where it was), with the
 * player bar still below; "Full screen" shows them on the whole screen. `Escape` or the close button goes back to
 * the page. The background is the theme's surface color, tinted with the cover's color while "Accent from cover
 * art" is on, made readable for every line (as the page headers, `headerTint()`).
 *
 * @requirement REQ-LYR-004
 * @see docs/srs/08-lyrics.md
 */
export function LyricsStage() {
  const expanded = useLyrics((s) => s.expanded)
  if (!expanded) return null
  return <Stage />
}

function Stage() {
  const ref = useRef<HTMLElement>(null)
  const song = useCurrentSong()
  const [accentFromCover] = usePreference(ACCENT_FROM_COVER)
  const tint = useHeaderTint(accentFromCover ? song?.coverId : undefined)
  const [fullScreen, setFullScreen] = useState(false)

  useEffect(() => {
    const onChange = () => setFullScreen(document.fullscreenElement === ref.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Escape goes back to the page, unless something else (a menu, a dialog) takes it. In full screen the browser
  // takes it to leave full screen first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      setLyricsExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const close = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    setLyricsExpanded(false)
  }
  const toggleFullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void ref.current?.requestFullscreen?.()
  }

  return (
    <section
      ref={ref}
      className={tint ? 'lyrics-stage is-tinted' : 'lyrics-stage'}
      style={tint ? ({ '--stage-bg': tint } as CSSProperties) : undefined}
      aria-label="Large lyrics"
      data-tint={tint ?? undefined}
    >
      <div className="lyrics-stage-bar">
        <span className="lyrics-stage-song">{song ? `${song.title} · ${song.artist}` : ''}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
          title={fullScreen ? 'Exit full screen' : 'Full screen'}
          onClick={toggleFullScreen}
        >
          {fullScreen ? <ShrinkIcon size={20} /> : <ExpandIcon size={20} />}
        </button>
        <button type="button" className="icon-button" aria-label="Close large lyrics" title="Close" onClick={close}>
          <CloseIcon size={20} />
        </button>
      </div>
      <LyricsContent large />
    </section>
  )
}
