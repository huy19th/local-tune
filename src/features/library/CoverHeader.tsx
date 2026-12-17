import type { CSSProperties, ReactNode } from 'react'
import { useHeaderTint } from '../accent/headerTint'

/**
 * The header of an album or playlist page, tinted with the main color of its cover and fading into the page toward
 * the song list. It shows at once in the neutral surface color; the tint fades in once its color is worked out.
 * Neutral for no cover or a cover without color; not tinted with the Cover skin (`skins.css`).
 *
 * @requirement REQ-UI-019
 * @see docs/srs/07-ui.md
 */
export function CoverHeader({ coverId, children }: { coverId: string | undefined; children: ReactNode }) {
  const tint = useHeaderTint(coverId)
  return (
    <header
      className={tint ? 'detail-header cover-header is-tinted' : 'detail-header cover-header'}
      style={tint ? ({ '--header-tint': tint } as CSSProperties) : undefined}
      data-tint={tint ?? undefined}
    >
      {children}
    </header>
  )
}
