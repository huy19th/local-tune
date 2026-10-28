/** 75 → "1:15", 3725 → "1:02:05"; unknown → "–:––". */
export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '–:––'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** "2 albums · 14 songs" */
export function countsOf(albums: number, songs: number): string {
  return `${albums} ${albums === 1 ? 'album' : 'albums'} · ${songs.toLocaleString()} ${songs === 1 ? 'song' : 'songs'}`
}
