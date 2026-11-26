import { parseLyrics, timedLineCount } from './lrc'

/**
 * Sites to get timed lyrics from. The app never calls them: the user opens one, copies the LRC and pastes it.
 * LRCLIB's site has a search link; SpotScribe takes a Spotify link, so it opens its own page.
 *
 * @requirement REQ-LYR-003
 * @see docs/srs/08-lyrics.md
 */
export function lyricsToolLinks(artist: string, title: string) {
  const query = [artist, title].map((s) => s.trim()).filter(Boolean).join(' ')
  return [
    { name: 'LRCLIB', href: query ? `https://lrclib.net/search/${encodeURIComponent(query)}` : 'https://lrclib.net/' },
    { name: 'SpotScribe', href: 'https://spotscribe.io/spotify-transcript-generator' },
  ]
}

/** What the form says about the text: timed (with its line count), plain, or nothing when empty. */
export function lyricsKindOf(text: string): string {
  if (!text.trim()) return ''
  const lyrics = parseLyrics(text)
  const count = timedLineCount(lyrics)
  return lyrics.timed ? `Timed lyrics: ${count} ${count === 1 ? 'line' : 'lines'}` : 'Plain lyrics (no timestamps)'
}
