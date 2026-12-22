import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { usePageBarSlot } from '../../app/pageBar'
import { PauseIcon, PlayIcon } from '../../ui/icons'
import { scrollParentOf, visibleTopOf } from '../../ui/usePageScroll'
import { useHeaderTint } from '../accent/headerTint'

interface SlimBar {
  /** The page's name, shown next to the button. */
  name: string
  /** Whether the page is playing (the button shows Pause). */
  playing: boolean
  /** The name of the Play button when not playing, as in the header ("Play album"). */
  playLabel: string
  onPlay: () => void
}

/**
 * The header of an album or playlist page, tinted with the main color of its cover and fading into the page toward
 * the song list. It shows at once in the neutral surface color; the tint fades in once its color is worked out.
 * Neutral for no cover or a cover without color; not tinted with the Cover skin (`skins.css`).
 *
 * Once its Play button scrolls under the top bar, a slim bar with Play / Pause and the page's name shows just under
 * the top bar, in the same tint.
 *
 * @requirement REQ-UI-019
 * @see docs/srs/07-ui.md
 */
export function CoverHeader({ coverId, bar, children }: { coverId: string | undefined; bar: SlimBar; children: ReactNode }) {
  const tint = useHeaderTint(coverId)
  const header = useRef<HTMLElement>(null)
  const slimShown = useHeaderScrolledAway(header)
  const slot = usePageBarSlot()
  const tintStyle = tint ? ({ '--header-tint': tint } as CSSProperties) : undefined
  const label = bar.playing ? 'Pause' : bar.playLabel

  return (
    <>
      <header
        ref={header}
        className={tint ? 'detail-header cover-header is-tinted' : 'detail-header cover-header'}
        style={tintStyle}
        data-tint={tint ?? undefined}
      >
        {children}
      </header>
      {slot &&
        createPortal(
          <div
            className={`page-bar${slimShown ? ' is-shown' : ''}${tint ? ' is-tinted' : ''}`}
            style={tintStyle}
            data-testid="page-bar"
            aria-hidden={!slimShown}
          >
            <button
              type="button"
              className="icon-button play-button page-bar-play"
              aria-label={label}
              title={label}
              tabIndex={slimShown ? undefined : -1}
              onClick={bar.onPlay}
            >
              {bar.playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <span className="page-bar-name">{bar.name}</span>
          </div>,
          slot,
        )}
    </>
  )
}

/** Whether the header's Play button (or the header, without one) has scrolled up under the top bar. */
function useHeaderScrolledAway(header: RefObject<HTMLElement | null>): boolean {
  const [away, setAway] = useState(false)
  useLayoutEffect(() => {
    const element = header.current
    if (!element) return
    const scroller = scrollParentOf(element)
    const target = scroller === document.scrollingElement ? window : scroller
    const update = () => {
      const anchor = element.querySelector('.detail-play') ?? element
      const top = scroller.getBoundingClientRect().top + visibleTopOf(scroller)
      setAway(anchor.getBoundingClientRect().bottom <= top)
    }
    update()
    target.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      target.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [header])
  return away
}
