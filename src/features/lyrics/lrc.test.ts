import { describe, expect, it } from 'vitest'
import { currentLineIndex, isTimed, lrcTimestamp, parseLyrics, timedLineCount } from './lrc'

describe('REQ-LYR-002: LRC parsing', () => {
  it('reads timed lines without their timestamps', () => {
    const lyrics = parseLyrics('[ar:Someone]\n[00:01.50] First\n[00:03.00]Second\n')
    expect(lyrics.timed).toBe(true)
    expect(lyrics.lines).toEqual([
      { time: 1.5, text: 'First' },
      { time: 3, text: 'Second' },
    ])
  })

  it('handles several timestamps on a line, lines out of order, offsets and empty lines', () => {
    const lyrics = parseLyrics('[offset:500]\n[00:10.00][00:02.00]Chorus\n[00:05.00]\n[00:01.000]Intro')
    expect(lyrics.lines).toEqual([
      { time: 0.5, text: 'Intro' },
      { time: 1.5, text: 'Chorus' },
      { time: 4.5, text: '' },
      { time: 9.5, text: 'Chorus' },
    ])
  })

  it('strips enhanced LRC word timings', () => {
    expect(parseLyrics('[00:01.00]<00:01.00> Hello <00:01.50> world').lines[0]!.text).toBe('Hello world')
  })

  it('keeps plain lyrics as plain lines', () => {
    const lyrics = parseLyrics('\nLine one\n\nLine two\n')
    expect(lyrics.timed).toBe(false)
    expect(lyrics.lines.map((l) => l.text)).toEqual(['Line one', '', 'Line two'])
    expect(timedLineCount(lyrics)).toBe(0)
  })

  it('counts text as timed only when most lines have timestamps', () => {
    expect(isTimed('[00:01.00]a\n[00:02.00]b\nc')).toBe(true)
    expect(isTimed('[00:01.00]a\nb\nc')).toBe(false)
    expect(isTimed('[ti:Title]\nverse')).toBe(false)
    expect(timedLineCount(parseLyrics('[00:01.00]a\n[00:02.00]\n[00:03.00]b'))).toBe(2)
  })

  it('finds the line being sung', () => {
    const { lines } = parseLyrics('[00:01.00]a\n[00:02.00]b\n[00:04.00]c')
    expect(currentLineIndex(lines, 0.5)).toBe(-1)
    expect(currentLineIndex(lines, 1)).toBe(0)
    expect(currentLineIndex(lines, 3.9)).toBe(1)
    expect(currentLineIndex(lines, 100)).toBe(2)
  })

  it('formats LRC timestamps', () => {
    expect(lrcTimestamp(83.456)).toBe('[01:23.46]')
    expect(lrcTimestamp(0)).toBe('[00:00.00]')
  })
})
