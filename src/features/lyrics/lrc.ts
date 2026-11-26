/**
 * Lyrics text as the panel shows it: plain lines, or timed lines from LRC (`[mm:ss.xx] line`).
 * Pure, so it is unit-tested without a file.
 *
 * @requirement REQ-LYR-002
 * @requirement REQ-LYR-003
 * @see docs/srs/08-lyrics.md
 */

export interface LyricsLine {
  /** Seconds from the start of the song; null for plain lyrics. */
  time: number | null
  text: string
}

export interface ParsedLyrics {
  timed: boolean
  lines: LyricsLine[]
}

const TIMESTAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const LEADING_TIMESTAMPS = /^\s*(?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]\s*)+/
const HEADER = /^\s*\[([a-z#]+):(.*)\]\s*$/i
/** Enhanced LRC word timings (`<00:12.34>`), stripped: lines are highlighted as a whole. */
const WORD_TIMESTAMP = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>\s?/g

const secondsOf = (min: string, sec: string, frac = '') => Number(min) * 60 + Number(sec) + (frac ? Number(frac) / 10 ** frac.length : 0)

/** Whether the text is LRC: most of its non-empty, non-header lines start with a timestamp. */
export function isTimed(text: string): boolean {
  let timed = 0
  let other = 0
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue
    if (LEADING_TIMESTAMPS.test(line)) timed++
    else if (!HEADER.test(line)) other++
  }
  return timed > 0 && timed >= other
}

/**
 * Parses lyrics. LRC: several timestamps on one line give one line each, lines are sorted by time, `[offset:ms]`
 * is applied (positive = earlier), header tags are dropped, lines without a timestamp are dropped and empty lines
 * are kept (as pauses). Plain text: one line per line, empty lines kept.
 */
export function parseLyrics(text: string): ParsedLyrics {
  const rawLines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (!isTimed(text)) {
    const lines = rawLines.map((line) => ({ time: null, text: line.trim() }))
    while (lines.length > 0 && !lines[lines.length - 1]!.text) lines.pop()
    while (lines.length > 0 && !lines[0]!.text) lines.shift()
    return { timed: false, lines }
  }

  let offset = 0
  const lines: LyricsLine[] = []
  for (const raw of rawLines) {
    const header = !LEADING_TIMESTAMPS.test(raw) && raw.match(HEADER)
    if (header) {
      if (header[1]!.toLowerCase() === 'offset') offset = (Number(header[2]) || 0) / 1000
      continue
    }
    const prefix = raw.match(LEADING_TIMESTAMPS)?.[0]
    if (!prefix) continue
    const lineText = raw.slice(prefix.length).replace(WORD_TIMESTAMP, '').trim()
    for (const m of prefix.matchAll(TIMESTAMP)) lines.push({ time: secondsOf(m[1]!, m[2]!, m[3]), text: lineText })
  }
  for (const line of lines) line.time = Math.max(0, line.time! - offset)
  lines.sort((a, b) => a.time! - b.time!)
  return { timed: true, lines }
}

/** Number of timed lines with text, for "Timed lyrics: 42 lines". */
export const timedLineCount = (lyrics: ParsedLyrics) => (lyrics.timed ? lyrics.lines.filter((l) => l.text).length : 0)

/** Index of the line being sung at `time` seconds (the last line starting at or before it); -1 before the first. */
export function currentLineIndex(lines: readonly LyricsLine[], time: number): number {
  let low = 0
  let high = lines.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if ((lines[mid]!.time ?? Infinity) <= time) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** Seconds as an LRC timestamp, `[mm:ss.xx]`. */
export function lrcTimestamp(seconds: number): string {
  const hundredths = Math.round(seconds * 100)
  return `[${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}]`
}
