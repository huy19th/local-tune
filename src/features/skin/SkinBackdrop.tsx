import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePreference } from '../../app/preferences'
import { db } from '../../db/schema'
import { useMediaQuery } from '../../ui/useMediaQuery'
import { useCurrentSong } from '../player/player'
import { applySkin, effectiveSkin, FORCED_COLORS_QUERY, REDUCED_TRANSPARENCY_QUERY, SKIN } from './skin'

/** How long a new cover takes to fade in over the previous one (skins.css), before the previous one is dropped. */
export const COVER_FADE_MS = 600

export interface CoverUrls {
  create(blob: Blob): string
  revoke(url: string): void
}

const objectUrls: CoverUrls = { create: (blob) => URL.createObjectURL(blob), revoke: (url) => URL.revokeObjectURL(url) }
const loadCoverBlob = async (coverId: string) => (await db.covers.get(coverId))?.blob

/**
 * Object URLs of the backdrop's cover layers, oldest first: the newest fades in over the previous one, which is
 * then dropped and its URL revoked. Empty when there is no `coverId` or the cover can't be read.
 */
function useCoverLayers(coverId: string | undefined, loadCover: (coverId: string) => Promise<Blob | undefined>, urls: CoverUrls) {
  const layersRef = useRef<string[]>([])
  const [layers, setLayers] = useState<string[]>([])

  useEffect(() => {
    const update = (next: string[]) => {
      layersRef.current = next
      setLayers(next)
    }
    const clear = () => {
      layersRef.current.forEach((url) => urls.revoke(url))
      update([])
    }
    if (!coverId) {
      clear()
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    loadCover(coverId).then(
      (blob) => {
        if (cancelled) return
        if (!blob) return clear()
        update([...layersRef.current, urls.create(blob)])
        timer = setTimeout(() => {
          const old = layersRef.current.slice(0, -1)
          old.forEach((url) => urls.revoke(url))
          update(layersRef.current.slice(-1))
        }, COVER_FADE_MS)
      },
      () => !cancelled && clear(),
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [coverId, loadCover, urls])

  useEffect(
    () => () => {
      layersRef.current.forEach((url) => urls.revoke(url))
      layersRef.current = []
    },
    [urls],
  )

  return layers
}

export interface SkinBackdropProps {
  /** The current song's cover, if any. */
  coverId?: string
  loadCover?: (coverId: string) => Promise<Blob | undefined>
  urls?: CoverUrls
}

/**
 * Applies the chosen skin to `<html>` and draws the backdrop that Glass and Cover show through: one fixed layer
 * behind the whole app, blurred once, so nothing is blurred per row. Cover shows the current song's cover art
 * under a scrim of the page color; without one it falls back to Tinted.
 *
 * @requirement REQ-UI-008
 * @see docs/srs/07-ui.md
 */
export function SkinBackdrop({ coverId, loadCover = loadCoverBlob, urls = objectUrls }: SkinBackdropProps) {
  const [choice] = usePreference(SKIN)
  const reducedTransparency = useMediaQuery(REDUCED_TRANSPARENCY_QUERY)
  const forcedColors = useMediaQuery(FORCED_COLORS_QUERY)
  const showsCover = choice === 'cover' && !reducedTransparency && !forcedColors
  const layers = useCoverLayers(showsCover ? coverId : undefined, loadCover, urls)
  const skin = effectiveSkin(choice, { hasCover: layers.length > 0, reducedTransparency, forcedColors })

  // Before the browser paints, so the app doesn't show one frame of the wrong skin.
  useLayoutEffect(() => applySkin(skin), [skin])

  if (skin === 'glass') return <div className="skin-backdrop skin-backdrop-glass" aria-hidden="true" />
  if (skin !== 'cover') return null
  return (
    <div className="skin-backdrop skin-backdrop-cover" aria-hidden="true">
      {layers.map((url) => (
        <div key={url} className="skin-cover" data-testid="skin-cover" style={{ backgroundImage: `url("${url}")` }} />
      ))}
    </div>
  )
}

/** The skin for the song that is playing. */
export function AppSkin() {
  const song = useCurrentSong()
  return <SkinBackdrop coverId={song?.coverId} />
}
