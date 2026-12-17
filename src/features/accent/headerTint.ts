import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from '../../db/schema'
import { headerTint, type Rgb } from './color'
import { effectiveTheme, extractCoverColor, subscribeTheme, whenIdle } from './coverAccent'

/** Each cover's main color, worked out once per cover for the session, in idle time. */
const colors = new Map<string, Promise<Rgb | null>>()

function coverColor(coverId: string): Promise<Rgb | null> {
  let color = colors.get(coverId)
  if (!color) {
    color = whenIdle(async () => {
      const blob = (await db.covers.get(coverId))?.blob
      return blob ? extractCoverColor(blob) : null
    }).catch(() => null)
    colors.set(coverId, color)
  }
  return color
}

const subscribe = (listener: () => void) => subscribeTheme(listener)

/**
 * The color a page header is tinted with (REQ-UI-019): the main color of `coverId`, made readable under the header's
 * text in the theme in effect, and following theme changes. `null` while it is worked out, and for no cover or a
 * cover without color (grey, black and white): the header stays neutral.
 *
 * @requirement REQ-UI-019
 * @see docs/srs/07-ui.md
 */
export function useHeaderTint(coverId: string | undefined): string | null {
  const theme = useSyncExternalStore(subscribe, () => effectiveTheme(), () => 'light' as const)
  const [color, setColor] = useState<{ coverId: string; rgb: Rgb | null } | null>(null)
  useEffect(() => {
    if (!coverId) return
    let cancelled = false
    void coverColor(coverId).then((rgb) => {
      if (!cancelled) setColor({ coverId, rgb })
    })
    return () => {
      cancelled = true
    }
  }, [coverId])
  const rgb = color && color.coverId === coverId ? color.rgb : null
  return rgb ? headerTint(rgb, theme) : null
}
