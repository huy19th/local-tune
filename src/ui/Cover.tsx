import { useEffect, useState } from 'react'
import { db } from '../db/schema'
import { NoteIcon } from './icons'

// One object URL per cover for the whole session: covers are shared by many songs and re-shown often.
const urls = new Map<string, Promise<string | null>>()

function coverUrl(coverId: string): Promise<string | null> {
  let url = urls.get(coverId)
  if (!url) {
    url = db.covers.get(coverId).then((cover) => (cover ? URL.createObjectURL(cover.blob) : null))
    urls.set(coverId, url)
  }
  return url
}

/** A song's cover art, or a placeholder when it has none. */
export function Cover({ coverId, size }: { coverId?: string; size: number }) {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null)

  useEffect(() => {
    if (!coverId) return
    let cancelled = false
    void coverUrl(coverId).then((url) => {
      if (!cancelled) setLoaded({ id: coverId, url })
    })
    return () => {
      cancelled = true
    }
  }, [coverId])

  const url = loaded && loaded.id === coverId ? loaded.url : null
  return (
    <span className="cover" style={{ width: size, height: size }}>
      {url ? <img src={url} alt="" width={size} height={size} /> : <NoteIcon size={Math.round(size * 0.5)} />}
    </span>
  )
}

/** One cover, or four in a 2×2 square (a playlist's albums, REQ-PL-001). */
export function CoverMosaic({ coverIds, size }: { coverIds: readonly (string | undefined)[]; size: number }) {
  if (coverIds.length < 4) return <Cover coverId={coverIds[0]} size={size} />
  return (
    <span className="cover cover-mosaic" style={{ width: size, height: size }}>
      {coverIds.slice(0, 4).map((coverId, i) => (
        <Cover key={i} coverId={coverId} size={size / 2} />
      ))}
    </span>
  )
}
